"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { compressImage, uploadToSpace } from "@/lib/items/media";
import { useSignedUrls } from "@/lib/items/useSignedUrls";
import { noteData, parseWallRow, type WallPos, type WallRow } from "@/lib/items/schemas";
import { Avatar } from "@/components/ui/Avatar";
import { DoodlePad, NoteComposer, PhotoComposer, StickerPicker } from "./Composers";
import { ItemSheet } from "./ItemSheet";
import { WallCard } from "./WallCard";
import { WALL_H, WALL_W, cardSize, type Comment, type Reaction, type RoomMember } from "./types";

type Props = {
  spaceId: string;
  me: string;
  isOwner: boolean;
  dark: boolean;
  members: RoomMember[];
  initialItems: WallRow[];
  initialReactions: Reaction[];
  initialComments: Comment[];
  signed: Record<string, string>;
};

type RawItem = Parameters<typeof parseWallRow>[0] & { wall: unknown };
type Composer = null | { kind: "note"; editId?: string } | { kind: "sticker" } | { kind: "doodle" } | { kind: "photo"; file: File };

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function RoomWall(props: Props) {
  const { spaceId, me, isOwner } = props;
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<Map<string, WallRow>>(() => new Map(props.initialItems.map((i) => [i.id, i])));
  const [reactions, setReactions] = useState<Reaction[]>(props.initialReactions);
  const [comments, setComments] = useState<Comment[]>(props.initialComments);
  const [members, setMembers] = useState(() => new Map(props.members.map((m) => [m.user_id, m])));
  const [online, setOnline] = useState<string[]>([]);
  const [status, setStatus] = useState<"connecting" | "live" | "offline">("connecting");
  const [composer, setComposer] = useState<Composer>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 4000);
  }, []);

  // ---------- scale the wall to the screen ----------
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.max(0.5, Math.min(1, el.clientWidth / WALL_W))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---------- live updates ----------
  useEffect(() => {
    const filter = `space_id=eq.${spaceId}`;
    const onItem = (p: RealtimePostgresChangesPayload<RawItem>) => {
      if (p.eventType === "DELETE") {
        const id = (p.old as { id?: string }).id;
        if (id) setItems((m) => (m.has(id) ? (m.delete(id), new Map(m)) : m));
        return;
      }
      const row = p.new.wall ? parseWallRow(p.new) : null;
      setItems((m) => {
        const next = new Map(m);
        if (row) next.set(row.id, row);
        else next.delete(p.new.id);
        return next;
      });
    };
    const db = supabase
      .channel(`room-db:${spaceId}`)
      // Realtime can't filter DELETE events (the old row only carries its primary key), so deletes
      // are subscribed unfiltered and simply ignored when the id isn't on this wall.
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "items", filter }, onItem)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "items", filter }, onItem)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "items" }, onItem)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "reactions" }, (p) => {
        const r = p.old as Reaction;
        setReactions((rs) => rs.filter((x) => !(x.item_id === r.item_id && x.user_id === r.user_id && x.emoji === r.emoji)));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "comments" }, (p) => {
        const id = (p.old as { id?: string }).id;
        setComments((cs) => cs.filter((x) => x.id !== id));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "reactions", filter }, (p) => {
        if (p.eventType === "INSERT") {
          const r = p.new as Reaction;
          setReactions((rs) => (rs.some((x) => x.item_id === r.item_id && x.user_id === r.user_id && x.emoji === r.emoji) ? rs : [...rs, r]));
        } else if (p.eventType === "DELETE") {
          const r = p.old as Reaction;
          setReactions((rs) => rs.filter((x) => !(x.item_id === r.item_id && x.user_id === r.user_id && x.emoji === r.emoji)));
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter }, (p) => {
        if (p.eventType === "INSERT") {
          const c = p.new as Comment;
          setComments((cs) => (cs.some((x) => x.id === c.id) ? cs : [...cs, c]));
        } else if (p.eventType === "DELETE") {
          const id = (p.old as { id?: string }).id;
          setComments((cs) => cs.filter((x) => x.id !== id));
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "space_members", filter }, async (p) => {
        const uid = (p.new as { user_id: string }).user_id;
        const { data } = await supabase.from("profiles").select("id, display_name, color").eq("id", uid).maybeSingle();
        if (data) setMembers((m) => new Map(m).set(uid, { user_id: uid, name: data.display_name, color: data.color, avatar_url: null, role: "member" }));
      })
      .subscribe((s) => setStatus(s === "SUBSCRIBED" ? "live" : s === "CLOSED" ? "connecting" : s === "CHANNEL_ERROR" || s === "TIMED_OUT" ? "offline" : "connecting"));

    // Presence: who has the Room open right now (private channel, members only).
    let presence: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      presence = supabase.channel(`space:${spaceId}:room`, { config: { private: true, presence: { key: me } } });
      presence
        .on("presence", { event: "sync" }, () => setOnline(Object.keys(presence!.presenceState())))
        .subscribe((s) => s === "SUBSCRIBED" && presence!.track({ at: Date.now() }));
    });
    const onOnline = () => setStatus("connecting");
    const onOffline = () => setStatus("offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      cancelled = true;
      supabase.removeChannel(db);
      if (presence) supabase.removeChannel(presence);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [supabase, spaceId, me]);

  // ---------- derived ----------
  const sorted = useMemo(() => [...items.values()].sort((a, b) => a.wall.z - b.wall.z), [items]);
  // Render in a stable order (z-index handles stacking): reordering DOM nodes mid-drag would drop pointer capture.
  const stable = useMemo(() => [...items.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)), [items]);
  const pinned = useMemo(() => sorted.filter((i) => i.pinned_at).sort((a, b) => b.pinned_at!.localeCompare(a.pinned_at!)), [sorted]);
  const paths = useMemo(() => sorted.flatMap((i) => ("path" in i.data ? [i.data.path] : [])), [sorted]);
  const urls = useSignedUrls(paths, props.signed);
  const maxZ = sorted.length ? sorted[sorted.length - 1].wall.z : 0;
  const reactionsFor = useCallback(
    (id: string) => {
      const counts = new Map<string, { emoji: string; count: number; mine: boolean }>();
      reactions.forEach((r) => {
        if (r.item_id !== id) return;
        const c = counts.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
        c.count++;
        c.mine ||= r.user_id === me;
        counts.set(r.emoji, c);
      });
      return [...counts.values()].sort((a, b) => b.count - a.count);
    },
    [reactions, me],
  );

  // ---------- writes ----------
  /** Find a spot in the visible part of the wall that overlaps existing things as little as possible. */
  function placement(kind: string, data: object): WallPos {
    const { w, h } = cardSize(kind, data as never);
    const el = scroller.current;
    const left = el ? el.scrollLeft / scale : 0;
    const top = el ? el.scrollTop / scale : 0;
    const vw = el ? el.clientWidth / scale : WALL_W;
    const vh = el ? el.clientHeight / scale : WALL_H;
    const minX = Math.max(10, left + 10);
    const maxX = Math.max(minX, Math.min(WALL_W - w - 10, left + vw - w - 10));
    const minY = Math.max(10, top + 10);
    const maxY = Math.max(minY, Math.min(WALL_H - h - 10, top + vh - h - 10));
    const boxes = sorted.map((i) => ({ ...i.wall, ...cardSize(i.kind, i.data as never) }));
    let best = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, score: Infinity };
    for (let t = 0; t < 40; t++) {
      const x = rand(minX, maxX);
      const y = rand(minY, maxY);
      const score = boxes.reduce((sum, bx) => {
        const ox = Math.max(0, Math.min(x + w, bx.x + bx.w) - Math.max(x, bx.x));
        const oy = Math.max(0, Math.min(y + h, bx.y + bx.h) - Math.max(y, bx.y));
        return sum + ox * oy;
      }, 0);
      if (score < best.score) best = { x, y, score };
      if (score === 0) break;
    }
    return { x: Math.round(best.x), y: Math.round(best.y), rotation: Math.round(rand(-6, 6) * 10) / 10, z: maxZ + 1 };
  }

  async function addItem(kind: WallRow["kind"], data: object) {
    const wall = placement(kind, data);
    const { data: row, error } = await supabase
      .from("items")
      .insert({ space_id: spaceId, author_id: me, kind, data: data as never, wall: wall as never })
      .select("id, space_id, author_id, kind, data, wall, pinned_at, created_at")
      .single();
    if (error || !row) throw new Error(error?.message ?? "Couldn't save");
    const parsed = parseWallRow(row);
    if (parsed) setItems((m) => new Map(m).set(parsed.id, parsed));
    return row.id as string;
  }

  async function saveFile(blob: Blob, ext: "jpg" | "png", width: number, height: number, kind: "photo" | "doodle", extra: object = {}) {
    const path = await uploadToSpace(supabase, spaceId, blob, ext);
    try {
      const id = await addItem(kind, { path, width, height, ...extra });
      await supabase.from("media").insert({ space_id: spaceId, owner_id: me, item_id: id, path, mime: blob.type, width, height, bytes: blob.size });
    } catch (e) {
      await supabase.storage.from("space-media").remove([path]);
      throw e;
    }
  }

  const guard = (fn: () => Promise<unknown>) => async () => {
    try {
      await fn();
      setComposer(null);
    } catch (e) {
      flash(`Couldn't save: ${e instanceof Error ? e.message : "something went wrong"}`);
    }
  };

  async function moveItem(id: string, pos: WallPos) {
    const prev = items.get(id);
    setItems((m) => {
      const it = m.get(id);
      return it ? new Map(m).set(id, { ...it, wall: pos }) : m;
    });
    const { error } = await supabase.from("items").update({ wall: pos as never }).eq("id", id);
    if (error && prev) {
      setItems((m) => new Map(m).set(id, prev));
      flash("Couldn't move that. Check your connection.");
    }
  }

  async function toggleReaction(itemId: string, emoji: string) {
    const mine = reactions.some((r) => r.item_id === itemId && r.user_id === me && r.emoji === emoji);
    if (mine) {
      setReactions((rs) => rs.filter((r) => !(r.item_id === itemId && r.user_id === me && r.emoji === emoji)));
      const { error } = await supabase.from("reactions").delete().match({ item_id: itemId, user_id: me, emoji });
      if (error) flash(error.message);
    } else {
      setReactions((rs) => [...rs, { item_id: itemId, user_id: me, emoji }]);
      const { error } = await supabase.from("reactions").insert({ item_id: itemId, space_id: spaceId, user_id: me, emoji });
      if (error) flash(error.message);
    }
  }

  async function addComment(itemId: string, body: string) {
    const { data, error } = await supabase
      .from("comments")
      .insert({ item_id: itemId, space_id: spaceId, author_id: me, body })
      .select("id, item_id, author_id, body, created_at")
      .single();
    if (error) return flash(`Couldn't post: ${error.message}`);
    setComments((cs) => (cs.some((c) => c.id === data.id) ? cs : [...cs, data]));
  }

  async function deleteComment(id: string) {
    const { error } = await supabase.from("comments").delete().eq("id", id);
    if (error) return flash(error.message);
    setComments((cs) => cs.filter((c) => c.id !== id));
  }

  async function togglePin(it: WallRow) {
    const pinned_at = it.pinned_at ? null : new Date().toISOString();
    const { error } = await supabase.from("items").update({ pinned_at }).eq("id", it.id);
    if (error) return flash(error.message);
    setItems((m) => new Map(m).set(it.id, { ...it, pinned_at }));
  }

  async function deleteItem(it: WallRow) {
    const { error } = await supabase.from("items").delete().eq("id", it.id);
    if (error) return flash(error.message);
    if ("path" in it.data && it.author_id === me) await supabase.storage.from("space-media").remove([it.data.path]);
    setItems((m) => (m.delete(it.id), new Map(m)));
    setOpenId(null);
  }

  // ---------- drag ----------
  // The ref holds the live position so pointerup never reads a stale render.
  const drag = useRef<{ id: string; sx: number; sy: number; pos: WallPos; ox: number; oy: number; moved: boolean } | null>(null);
  function onPointerDown(e: React.PointerEvent, it: WallRow) {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: it.id, sx: e.clientX, sy: e.clientY, pos: it.wall, ox: it.wall.x, oy: it.wall.y, moved: false };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / scale;
    const dy = (e.clientY - d.sy) / scale;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    const it = items.get(d.id);
    if (!it) return;
    const { w, h } = cardSize(it.kind, it.data as never);
    if (!d.moved) d.pos = { ...d.pos, z: it.wall.z === maxZ ? maxZ : maxZ + 1 };
    d.moved = true;
    d.pos = {
      ...d.pos,
      x: Math.round(Math.max(-w / 2, Math.min(WALL_W - w / 2, d.ox + dx))),
      y: Math.round(Math.max(-h / 4, Math.min(WALL_H - h / 2, d.oy + dy))),
    };
    const pos = d.pos;
    setItems((m) => {
      const cur = m.get(d.id);
      return cur ? new Map(m).set(d.id, { ...cur, wall: pos }) : m;
    });
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) return setOpenId(d.id);
    moveItem(d.id, d.pos);
  }

  // ---------- render ----------
  const open = openId ? items.get(openId) : undefined;
  const onlineMembers = online.map((id) => members.get(id)).filter(Boolean) as RoomMember[];
  const editing = composer?.kind === "note" && composer.editId ? items.get(composer.editId) : undefined;

  return (
    <div>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Add to the wall">
          <button onClick={() => setComposer({ kind: "note" })} className="btn btn-primary px-4 py-2.5 text-sm">📝 Note</button>
          <button onClick={() => fileRef.current?.click()} className="btn btn-ghost px-4 py-2.5 text-sm">🖼️ Photo</button>
          <button onClick={() => setComposer({ kind: "doodle" })} className="btn btn-ghost px-4 py-2.5 text-sm">✏️ Doodle</button>
          <button onClick={() => setComposer({ kind: "sticker" })} className="btn btn-ghost px-4 py-2.5 text-sm">✨ Sticker</button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            data-testid="photo-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) setComposer({ kind: "photo", file: f });
            }}
          />
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold" aria-live="polite">
          {status === "live" ? (
            <span className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 shadow-paper" data-testid="room-status">
              <span className="h-2 w-2 rounded-full bg-[#4caf6e]" />
              {onlineMembers.length > 1 ? (
                <>
                  <span className="flex">
                    {onlineMembers.slice(0, 4).map((m, i) => (
                      <span key={m.user_id} style={{ marginLeft: i ? -8 : 0 }}>
                        <Avatar person={{ display_name: m.name, color: m.color, avatar_url: m.avatar_url }} size={22} />
                      </span>
                    ))}
                  </span>
                  {onlineMembers.length} here now
                </>
              ) : (
                "Live"
              )}
            </span>
          ) : (
            <span className={`rounded-full px-3 py-1.5 shadow-paper ${status === "offline" ? "bg-rose-soft text-rose-deep" : "bg-white/80 text-ink-soft"}`} data-testid="room-status">
              {status === "offline" ? "Offline. Changes from others will show when you reconnect." : "Connecting…"}
            </span>
          )}
        </div>
      </div>

      {/* Pinned memories */}
      {pinned.length > 0 && (
        <section className="mt-5" aria-label="Pinned memories">
          <h3 className={`mb-2 text-xs font-bold uppercase tracking-[0.14em] ${props.dark ? "text-[#d9cdea]" : "text-ink-soft"}`}>📌 Pinned memories</h3>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
            {pinned.map((p) => (
              <button key={p.id} onClick={() => setOpenId(p.id)} className="shrink-0 rounded-2xl bg-white/90 p-2 text-left shadow-paper transition hover:-translate-y-0.5">
                <PinnedThumb item={p} url={"path" in p.data ? urls[p.data.path] : undefined} />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Wall */}
      <div
        ref={scroller}
        className="relative mt-4 overflow-auto rounded-[28px] shadow-[inset_0_2px_12px_rgba(43,27,23,0.08)]"
        style={{
          height: `min(${WALL_H * scale}px, 72dvh)`,
          background: props.dark ? "#2f2947" : "#f3dcc4",
          backgroundImage: props.dark
            ? "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)"
            : "radial-gradient(rgba(122,74,18,0.12) 1.2px, transparent 1.2px), radial-gradient(rgba(122,74,18,0.08) 1px, transparent 1px)",
          backgroundSize: "18px 18px, 29px 29px",
        }}
        data-testid="wall"
      >
        <div style={{ width: WALL_W * scale, height: WALL_H * scale, position: "relative" }}>
          <div style={{ width: WALL_W, height: WALL_H, transform: `scale(${scale})`, transformOrigin: "0 0", position: "absolute", inset: 0 }}>
            {stable.map((it) => (
              <div
                key={it.id}
                data-testid="wall-item"
                data-kind={it.kind}
                role="button"
                tabIndex={0}
                aria-label={`${it.kind}${it.kind === "note" ? `: ${(it.data as { text: string }).text}` : ""}`}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpenId(it.id)}
                onPointerDown={(e) => onPointerDown(e, it)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onLostPointerCapture={onPointerUp}
                className="absolute cursor-grab touch-none select-none outline-none transition-[filter] focus-visible:drop-shadow-[0_0_0_3px_var(--color-rose)] active:cursor-grabbing"
                style={{ left: it.wall.x, top: it.wall.y, zIndex: it.wall.z, rotate: `${it.wall.rotation}deg` }}
              >
                <WallCard
                  item={it}
                  url={"path" in it.data ? urls[it.data.path] : undefined}
                  reactions={reactionsFor(it.id)}
                  comments={comments.filter((c) => c.item_id === it.id).length}
                />
              </div>
            ))}
          </div>
          {!sorted.length && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center">
              <div className={props.dark ? "text-[#d9cdea]" : "text-ink-soft"}>
                <p className="text-5xl">🧷</p>
                <p className="font-display mt-3 text-2xl font-semibold">Your wall is empty</p>
                <p className="mt-1 max-w-xs text-sm">Stick up a note, a photo, a doodle or a sticker. Everyone in this Space sees it right away.</p>
              </div>
            </div>
          )}
        </div>
      </div>
      <p className={`mt-2 text-xs ${props.dark ? "text-[#d9cdea]" : "text-ink-faint"}`}>Drag things to arrange them. Tap one to react, comment or pin it.</p>

      {toast && (
        <div role="alert" className="fixed inset-x-4 bottom-24 z-[70] mx-auto max-w-sm rounded-2xl bg-ink px-4 py-3 text-center text-sm font-semibold text-white shadow-lift sm:bottom-6">
          {toast}
        </div>
      )}

      {composer?.kind === "note" && (
        <NoteComposer
          initial={editing && editing.kind === "note" ? editing.data : undefined}
          onClose={() => setComposer(null)}
          onSave={(d) =>
            guard(async () => {
              const data = noteData.parse(d);
              if (editing) {
                const { error } = await supabase.from("items").update({ data }).eq("id", editing.id);
                if (error) throw new Error(error.message);
                setItems((m) => new Map(m).set(editing.id, { ...editing, kind: "note", data } as WallRow));
              } else await addItem("note", data);
            })()
          }
        />
      )}
      {composer?.kind === "sticker" && (
        <StickerPicker onClose={() => setComposer(null)} onPick={(id) => guard(() => addItem("sticker", { sticker_id: id, size: 96 }))()} />
      )}
      {composer?.kind === "doodle" && (
        <DoodlePad
          onClose={() => setComposer(null)}
          onSave={(png) =>
            guard(async () => {
              const bmp = await createImageBitmap(png);
              await saveFile(png, "png", bmp.width, bmp.height, "doodle");
            })()
          }
        />
      )}
      {composer?.kind === "photo" && (
        <PhotoComposer
          file={composer.file}
          onClose={() => setComposer(null)}
          onSave={(caption) =>
            guard(async () => {
              if (!composer.file.type.startsWith("image/")) throw new Error("that file isn't an image");
              const { blob, width, height } = await compressImage(composer.file);
              await saveFile(blob, "jpg", width, height, "photo", { caption });
            })()
          }
        />
      )}
      {open && (
        <ItemSheet
          item={open}
          url={"path" in open.data ? urls[open.data.path] : undefined}
          me={me}
          canDelete={open.author_id === me || isOwner}
          members={members}
          reactions={reactions.filter((r) => r.item_id === open.id)}
          comments={comments.filter((c) => c.item_id === open.id).sort((a, b) => a.created_at.localeCompare(b.created_at))}
          onReact={(e) => toggleReaction(open.id, e)}
          onComment={(b) => addComment(open.id, b)}
          onDeleteComment={deleteComment}
          onPin={() => togglePin(open)}
          onEdit={open.kind === "note" && open.author_id === me ? () => (setOpenId(null), setComposer({ kind: "note", editId: open.id })) : undefined}
          onDelete={() => deleteItem(open)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

function PinnedThumb({ item, url }: { item: WallRow; url?: string }) {
  if (item.kind === "note")
    return (
      <span className="font-display line-clamp-3 block h-20 w-28 p-2 text-sm leading-tight" style={{ background: item.data.color, borderRadius: 4 }}>
        {item.data.text}
      </span>
    );
  if (item.kind === "sticker") return <span className="grid h-20 w-20 place-items-center text-3xl">✨</span>;
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-20 w-auto max-w-[140px] rounded-lg object-cover" />
  ) : (
    <span className="block h-20 w-24 animate-pulse rounded-lg bg-paper" />
  );
}
