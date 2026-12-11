"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { compressImage, uploadToSpace } from "@/lib/items/media";
import { useSignedUrls } from "@/lib/items/useSignedUrls";
import type { RoomMember } from "@/components/room/types";
import { loadMemories, parseMemRow, ITEM_COLUMNS, isOpen, type MemItem, type MemoriesData } from "@/lib/memories/model";
import { Capsules } from "./Capsules";
import { Collections } from "./Collections";
import { LetterComposer, Letters, newLetterDraft, type LetterDraft } from "./Letters";
import { MemorySheet, type SheetApi } from "./MemorySheet";
import { Timeline, type Occasion } from "./Timeline";
import type { Ctx } from "./shared";

type Tab = "timeline" | "letters" | "capsules" | "collections";

export function MemoriesBoard({ spaceId, me, isOwner, members }: { spaceId: string; me: string; isOwner: boolean; members: RoomMember[] }) {
  const supabase = useMemo(() => createClient(), []);
  const [data, setData] = useState<MemoriesData | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("timeline");
  const [openId, setOpenId] = useState<string | null>(null);
  const [letter, setLetter] = useState<LetterDraft | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [status, setStatus] = useState<"connecting" | "live" | "offline">("connecting");
  const pokeRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const flash = useCallback((t: string) => {
    setToast(t);
    setTimeout(() => setToast((x) => (x === t ? null : x)), 3500);
  }, []);

  const load = useCallback(async () => {
    try {
      const started = Date.now();
      const d = await loadMemories(supabase, spaceId);
      setData(d);
      setLoadedAt(started);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load memories");
    }
  }, [supabase, spaceId]);

  // Debounced reload for bursts of realtime events.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reloadSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(), 250);
  }, [load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load happens in the browser
    void load();
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Reload the moment the next sealed thing opens (times are compared with when the data was loaded,
  // so the timer isn't cancelled as the countdown passes zero).
  const nextUnlock = useMemo(() => {
    if (!data) return null;
    const times = [...data.teasers.map((t) => t.unlock_at), ...data.items.filter((i) => i.unlock_at && !isOpen(i, loadedAt)).map((i) => i.unlock_at!)].map((t) => new Date(t).getTime()).filter((t) => t > loadedAt);
    return times.length ? Math.min(...times) : null;
  }, [data, loadedAt]);
  useEffect(() => {
    if (!nextUnlock) return;
    const ms = Math.min(nextUnlock - Date.now() + 1200, 2 ** 31 - 1);
    const id = setTimeout(() => void load(), Math.max(ms, 500));
    return () => clearTimeout(id);
  }, [nextUnlock, load]);

  // Live: database changes, plus a members-only "poke" for sealed things others can't receive as rows.
  useEffect(() => {
    const filter = `space_id=eq.${spaceId}`;
    const db = supabase
      .channel(`memories-db:${spaceId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "items", filter }, reloadSoon)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "items" }, reloadSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "events", filter }, reloadSoon)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "reactions", filter }, reloadSoon)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "reactions" }, reloadSoon)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter }, reloadSoon)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "comments" }, reloadSoon)
      .subscribe((s) => setStatus(s === "SUBSCRIBED" ? "live" : s === "CHANNEL_ERROR" || s === "TIMED_OUT" ? "offline" : "connecting"));
    let cancelled = false;
    void supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      const ch = supabase.channel(`space:${spaceId}:memories`, { config: { private: true } });
      ch.on("broadcast", { event: "poke" }, reloadSoon).subscribe();
      pokeRef.current = ch;
    });
    const onOnline = () => {
      setStatus("connecting");
      void load();
    };
    const onOffline = () => setStatus("offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      cancelled = true;
      void supabase.removeChannel(db);
      if (pokeRef.current) void supabase.removeChannel(pokeRef.current);
      pokeRef.current = null;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [supabase, spaceId, reloadSoon, load]);

  const poke = () => void pokeRef.current?.send({ type: "broadcast", event: "poke", payload: {} });

  const items = useMemo(() => data?.items ?? [], [data]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const paths = useMemo(() => items.flatMap((i) => ("path" in i.data && i.data.path ? [i.data.path] : [])), [items]);
  const urls = useSignedUrls(paths);
  const ctx: Ctx = useMemo(() => ({ me, isOwner, members: new Map(members.map((m) => [m.user_id, m])), urls, now }), [me, isOwner, members, urls, now]);
  const collections = items.filter((i): i is Extract<MemItem, { kind: "collection" }> => i.kind === "collection").sort((a, b) => a.created_at.localeCompare(b.created_at));

  // ---------- writes ----------
  async function insertItem(row: Record<string, unknown>) {
    const { data: r, error: e } = await supabase
      .from("items")
      .insert({ space_id: spaceId, author_id: me, ...row } as never)
      .select(ITEM_COLUMNS)
      .single();
    if (e || !r) throw new Error(e?.message ?? "Couldn't save");
    const parsed = parseMemRow(r as Record<string, unknown>);
    if (parsed) setData((d) => (d ? { ...d, items: [parsed, ...d.items.filter((x) => x.id !== parsed.id)] } : d));
    return (r as { id: string }).id;
  }

  async function uploadImage(file: File) {
    const { blob, width, height } = await compressImage(file);
    const path = await uploadToSpace(supabase, spaceId, blob, "jpg");
    return { path, width, height, blob };
  }

  async function addPhoto(file: File, caption: string, date: string) {
    const up = await uploadImage(file);
    try {
      const id = await insertItem({ kind: "photo", data: { path: up.path, width: up.width, height: up.height, caption }, happened_on: date });
      await supabase.from("media").insert({ space_id: spaceId, owner_id: me, item_id: id, path: up.path, mime: up.blob.type, width: up.width, height: up.height, bytes: up.blob.size });
    } catch (e) {
      await supabase.storage.from("space-media").remove([up.path]);
      throw e;
    }
    flash("Added to your timeline ✓");
  }

  async function addNote(text: string, color: string, date: string) {
    await insertItem({ kind: "note", data: { text, color }, happened_on: date });
    flash("Added to your timeline ✓");
  }

  async function sendLetter(d: LetterDraft) {
    await insertItem({
      kind: "letter",
      data: { title: d.title.trim(), body: d.body.trim(), paper: d.paper, ...(d.occasion ? { occasion: d.occasion } : {}) },
      audience: d.audience,
      unlock_at: d.seal ? d.unlock_at : null,
    });
    if (d.seal) poke();
    setTab("letters");
    flash(d.seal ? "Sealed and sent 🔒" : "Letter sent 💌");
  }

  async function createCapsule(title: string, note: string, unlockAt: string) {
    await insertItem({ kind: "capsule", data: { title, note }, unlock_at: unlockAt });
    poke();
    flash("Capsule buried ⏳");
  }

  async function addToCapsule(capsuleId: string, text: string, file: File | null) {
    let up: Awaited<ReturnType<typeof uploadImage>> | null = null;
    if (file) up = await uploadImage(file);
    try {
      const id = await insertItem({ kind: "capsule_entry", parent_id: capsuleId, data: { text, ...(up ? { path: up.path, width: up.width, height: up.height } : {}) } });
      if (up) await supabase.from("media").insert({ space_id: spaceId, owner_id: me, item_id: id, path: up.path, mime: up.blob.type, width: up.width, height: up.height, bytes: up.blob.size });
    } catch (e) {
      if (up) await supabase.storage.from("space-media").remove([up.path]);
      throw e;
    }
    poke();
    flash("In the capsule ✓");
  }

  async function createCollection(title: string, emoji: string) {
    await insertItem({ kind: "collection", data: { title, emoji, item_ids: [] } });
  }

  async function setCollectionIds(collId: string, ids: string[]) {
    const c = byId.get(collId);
    if (!c || c.kind !== "collection") return;
    const next = { ...c.data, item_ids: ids };
    setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === collId ? ({ ...c, data: next } as MemItem) : x)) } : d));
    const { error: e } = await supabase.from("items").update({ data: next as never }).eq("id", collId);
    if (e) {
      flash(`Couldn't update the collection: ${e.message}`);
      void load();
    }
  }

  async function deleteItem(it: MemItem) {
    const { error: e } = await supabase.from("items").delete().eq("id", it.id);
    if (e) return flash(e.message);
    if ("path" in it.data && it.data.path && it.author_id === me) await supabase.storage.from("space-media").remove([it.data.path]);
    setData((d) => (d ? { ...d, items: d.items.filter((x) => x.id !== it.id && x.parent_id !== it.id) } : d));
    setOpenId(null);
  }

  const sheetApi: SheetApi = {
    async react(itemId, emoji) {
      const mine = data?.reactions.some((r) => r.item_id === itemId && r.user_id === me && r.emoji === emoji);
      setData((d) =>
        d ? { ...d, reactions: mine ? d.reactions.filter((r) => !(r.item_id === itemId && r.user_id === me && r.emoji === emoji)) : [...d.reactions, { item_id: itemId, user_id: me, emoji }] } : d,
      );
      const { error: e } = mine
        ? await supabase.from("reactions").delete().match({ item_id: itemId, user_id: me, emoji })
        : await supabase.from("reactions").insert({ item_id: itemId, space_id: spaceId, user_id: me, emoji });
      if (e) {
        flash(e.message);
        void load();
      }
    },
    async comment(itemId, body) {
      const { data: c, error: e } = await supabase.from("comments").insert({ item_id: itemId, space_id: spaceId, author_id: me, body }).select("id, item_id, author_id, body, created_at").single();
      if (e) return flash(`Couldn't post: ${e.message}`);
      setData((d) => (d && !d.comments.some((x) => x.id === c.id) ? { ...d, comments: [...d.comments, c] } : d));
    },
    async deleteComment(id) {
      const { error: e } = await supabase.from("comments").delete().eq("id", id);
      if (e) return flash(e.message);
      setData((d) => (d ? { ...d, comments: d.comments.filter((x) => x.id !== id) } : d));
    },
    async togglePin(it) {
      const pinned_at = it.pinned_at ? null : new Date().toISOString();
      const { error: e } = await supabase.from("items").update({ pinned_at }).eq("id", it.id);
      if (e) return flash(e.message);
      setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === it.id ? { ...x, pinned_at } : x)) } : d));
    },
    async setDate(it, day) {
      const { error: e } = await supabase.from("items").update({ happened_on: day }).eq("id", it.id);
      if (e) return flash(e.message);
      setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === it.id ? { ...x, happened_on: day } : x)) } : d));
      flash("Date updated ✓");
    },
    deleteItem,
    async toggleInCollection(collId, itemId) {
      const c = byId.get(collId);
      if (!c || c.kind !== "collection") return;
      const ids = c.data.item_ids.includes(itemId) ? c.data.item_ids.filter((x) => x !== itemId) : [...c.data.item_ids, itemId];
      await setCollectionIds(collId, ids);
    },
  };

  function writeFor(o: Occasion) {
    const at = new Date(o.at.getFullYear(), o.at.getMonth(), o.at.getDate(), 0, 0, 0);
    setLetter(newLetterDraft({ seal: true, unlock_at: at.toISOString(), occasion: o.event.title, title: o.event.title }));
  }

  if (error && !data) {
    return (
      <div className="paper-card p-8 text-center">
        <p className="text-4xl">🔌</p>
        <p className="font-display mt-2 text-2xl font-semibold">Couldn&apos;t load memories</p>
        <p className="mt-1 text-ink-soft">{error}</p>
        <button onClick={() => void load()} className="btn btn-primary mt-4 px-5 py-2.5">
          Try again
        </button>
      </div>
    );
  }
  if (!data) return <div className="h-[60vh] animate-pulse rounded-[24px] bg-white/60" data-testid="memories-loading" />;

  const letters = items.filter((i): i is Extract<MemItem, { kind: "letter" }> => i.kind === "letter");
  const waitingLetters = data.teasers.filter((t) => t.kind === "letter").length;
  const open = openId ? byId.get(openId) : undefined;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center gap-3">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist">
          {(
            [
              ["timeline", "📖 Timeline"],
              ["letters", `💌 Letters${waitingLetters ? ` (${waitingLetters} sealed)` : ""}`],
              ["capsules", "⏳ Time capsules"],
              ["collections", "🗂️ Collections"],
            ] as [Tab, string][]
          ).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${tab === k ? "bg-ink text-white" : "bg-white/80 text-ink-soft hover:text-ink"}`}>
              {l}
            </button>
          ))}
        </div>
        <span className={`ml-auto rounded-full px-3 py-1 text-xs font-bold ${status === "live" ? "bg-sage/40 text-[#2f6b3f]" : status === "offline" ? "bg-rose-soft text-rose-deep" : "bg-paper text-ink-soft"}`} data-testid="memories-status">
          {status === "live" ? "● Live" : status === "offline" ? "Offline" : "Connecting…"}
        </span>
      </div>

      {tab === "timeline" && <Timeline ctx={ctx} spaceId={spaceId} items={items} events={data.events} onOpen={setOpenId} onAddPhoto={addPhoto} onAddNote={addNote} onWriteFor={writeFor} />}
      {tab === "letters" && <Letters ctx={ctx} letters={letters} teasers={data.teasers} onWrite={() => setLetter(newLetterDraft())} onOpen={setOpenId} />}
      {tab === "capsules" && <Capsules ctx={ctx} items={items} teasers={data.teasers} onCreate={createCapsule} onAdd={addToCapsule} onOpenItem={setOpenId} />}
      {tab === "collections" && (
        <Collections
          ctx={ctx}
          collections={collections}
          byId={byId}
          onCreate={createCollection}
          onRemove={(c, i) => sheetApi.toggleInCollection(c, i)}
          onDelete={(c) => deleteItem(c)}
          onOpenItem={setOpenId}
        />
      )}

      {open && (
        <MemorySheet
          item={open}
          ctx={ctx}
          reactions={data.reactions.filter((r) => r.item_id === open.id)}
          comments={data.comments.filter((c) => c.item_id === open.id)}
          collections={open.kind === "collection" ? [] : collections}
          api={sheetApi}
          onClose={() => setOpenId(null)}
        />
      )}
      {letter && <LetterComposer ctx={ctx} initial={letter} onClose={() => setLetter(null)} onSend={sendLetter} />}
      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-[70] mx-auto max-w-sm rounded-2xl bg-ink px-4 py-3 text-center text-sm font-semibold text-white shadow-lift sm:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
