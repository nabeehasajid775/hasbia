"use client";
/* eslint-disable @next/next/no-img-element -- signed private-storage URLs and local object URLs */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { spaceStripStore, type SpaceTarget } from "@/lib/booth/spaceStore";
import { localStripStore, type SavedStrip } from "@/lib/booth/store";
import { stripData } from "@/lib/items/schemas";
import { Spinner } from "@/components/ui/form";
import { Modal } from "@/components/room/Modal";

export type SpaceStrip = {
  id: string;
  author_id: string;
  created_at: string;
  onWall: boolean;
  path: string;
  width: number;
  height: number;
  caption: string;
  url: string | null;
};

export function SpaceCollection({
  space,
  isOwner,
  members,
  initial,
}: {
  space: SpaceTarget;
  isOwner: boolean;
  members: Record<string, string>;
  initial: SpaceStrip[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [strips, setStrips] = useState(initial);
  const [open, setOpen] = useState<SpaceStrip | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [local, setLocal] = useState<SavedStrip[]>([]);
  const [importing, setImporting] = useState(false);

  // Strips saved on this device before Spaces existed can be copied in.
  useEffect(() => {
    localStripStore.list().then(setLocal).catch(() => setLocal([]));
  }, []);

  // New strips from other members appear live.
  useEffect(() => {
    const ch = supabase
      .channel(`strips:${space.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "items", filter: `space_id=eq.${space.id}` }, async (p) => {
        const row = p.new as { id: string; kind: string; author_id: string; created_at: string; data: unknown; wall: unknown };
        if (row.kind !== "strip") return;
        const d = stripData.safeParse(row.data);
        if (!d.success) return;
        const { data: signed } = await supabase.storage.from("space-media").createSignedUrl(d.data.path, 3600);
        setStrips((list) =>
          list.some((s) => s.id === row.id)
            ? list
            : [{ id: row.id, author_id: row.author_id, created_at: row.created_at, onWall: row.wall !== null, ...d.data, url: signed?.signedUrl ?? null }, ...list],
        );
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "items" }, (p) => {
        const id = (p.old as { id?: string }).id;
        setStrips((list) => list.filter((s) => s.id !== id));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [supabase, space.id]);

  const groups = useMemo(() => {
    const m = new Map<string, SpaceStrip[]>();
    strips.forEach((s) => {
      const k = new Date(s.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" });
      m.set(k, [...(m.get(k) ?? []), s]);
    });
    return [...m.entries()];
  }, [strips]);

  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  async function toggleWall(s: SpaceStrip) {
    const wall = s.onWall
      ? null
      : { x: Math.round(40 + Math.random() * 1200), y: Math.round(30 + Math.random() * 500), rotation: Math.round(Math.random() * 8 - 4), z: Math.floor(Date.now() / 1000) % 1_000_000 };
    const { error } = await supabase.from("items").update({ wall }).eq("id", s.id);
    if (error) throw new Error(error.message);
    const next = { ...s, onWall: !s.onWall };
    setStrips((list) => list.map((x) => (x.id === s.id ? next : x)));
    setOpen(next);
  }

  async function remove(s: SpaceStrip) {
    const { error } = await supabase.from("items").delete().eq("id", s.id);
    if (error) throw new Error(error.message);
    if (s.author_id === space.me) await supabase.storage.from("space-media").remove([s.path]);
    setStrips((list) => list.filter((x) => x.id !== s.id));
    setOpen(null);
    setConfirmDelete(false);
  }

  async function download(s: SpaceStrip) {
    if (!s.url) return;
    const blob = await (await fetch(s.url)).blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hasbia-${s.created_at.slice(0, 10)}-${s.id.slice(0, 6)}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <div className="pb-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold">Strip collection</h2>
          <p className="text-ink-soft">
            {strips.length ? `${strips.length} ${strips.length === 1 ? "strip" : "strips"} taken together in ${space.name}.` : "Every strip anyone saves in this Space lands here."}
          </p>
        </div>
        {local.length > 0 && (
          <button onClick={() => setImporting(true)} className="btn btn-ghost px-4 py-2.5 text-sm">
            📥 Add strips from this device ({local.length})
          </button>
        )}
      </div>
      {error && <p role="alert" className="mb-4 rounded-2xl bg-rose-soft/70 px-4 py-3 text-sm font-semibold text-rose-deep">{error}</p>}

      {!strips.length ? (
        <div className="paper-card p-10 text-center">
          <p className="text-5xl">🎞️</p>
          <p className="font-display mt-3 text-2xl font-semibold">No strips yet</p>
          <p className="mt-1 text-ink-soft">Take the first one together.</p>
          <Link href={`/s/${space.id}/booth`} className="btn btn-primary mt-5">Open the booth</Link>
        </div>
      ) : (
        groups.map(([month, list]) => (
          <section key={month} className="mb-8">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-ink-soft">{month}</h3>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" data-testid="strip-grid">
              {list.map((s, i) => (
                <button
                  key={s.id}
                  onClick={() => (setOpen(s), setConfirmDelete(false))}
                  data-testid="strip"
                  className="group rounded-2xl bg-white/70 p-3 text-left shadow-paper transition hover:-translate-y-1 hover:shadow-lift"
                >
                  <div className="flex justify-center" style={{ rotate: `${[-1.5, 1, -0.5, 1.5][i % 4]}deg` }}>
                    {s.url ? (
                      <img src={s.url} alt={s.caption || "Photo strip"} className="max-h-64 w-auto shadow-lift" />
                    ) : (
                      <div className="h-48 w-24 animate-pulse bg-paper" />
                    )}
                  </div>
                  <p className="mt-3 truncate text-xs text-ink-soft">
                    <b className="text-ink">{members[s.author_id] ?? "Someone"}</b> · {new Date(s.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    {s.onWall && " · 🧷 on the wall"}
                  </p>
                </button>
              ))}
            </div>
          </section>
        ))
      )}

      {open && (
        <Modal title={open.caption || "Photo strip"} onClose={() => setOpen(null)}>
          <div className="flex justify-center">{open.url && <img src={open.url} alt="" className="max-h-[60dvh] w-auto shadow-lift" />}</div>
          <p className="mt-4 text-center text-sm text-ink-soft">
            Taken by <b>{members[open.author_id] ?? "someone"}</b> on {new Date(open.created_at).toLocaleDateString(undefined, { dateStyle: "long" })}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button onClick={() => act("dl", () => download(open))} className="btn btn-ghost px-4 py-2 text-sm">
              {busy === "dl" ? <Spinner /> : "⬇️"} Download
            </button>
            <button onClick={() => act("wall", () => toggleWall(open))} className="btn btn-ghost px-4 py-2 text-sm">
              {busy === "wall" ? <Spinner /> : "🧷"} {open.onWall ? "Take off the wall" : "Stick on the wall"}
            </button>
            {(open.author_id === space.me || isOwner) &&
              (confirmDelete ? (
                <button onClick={() => act("del", () => remove(open))} className="btn bg-rose-deep px-4 py-2 text-sm text-white">
                  {busy === "del" && <Spinner />} Delete for everyone
                </button>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="btn btn-ghost px-4 py-2 text-sm text-rose-deep">🗑 Delete</button>
              ))}
          </div>
        </Modal>
      )}
      {importing && (
        <ImportLocal
          local={local}
          space={space}
          onClose={() => setImporting(false)}
          onDone={(n) => {
            setImporting(false);
            if (n) setError(null);
          }}
        />
      )}
    </div>
  );
}

function ImportLocal({ local, space, onClose, onDone }: { local: SavedStrip[]; space: SpaceTarget; onClose: () => void; onDone: (n: number) => void }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const urls = useMemo(() => Object.fromEntries(local.map((s) => [s.id, URL.createObjectURL(s.blob)])), [local]);
  useEffect(() => () => Object.values(urls).forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const store = useMemo(() => spaceStripStore(space, { pinToWall: () => false }), [space]);

  async function go() {
    const list = local.filter((s) => picked.has(s.id));
    try {
      for (let i = 0; i < list.length; i++) {
        setProgress(`Uploading ${i + 1} of ${list.length}…`);
        await store.save(list[i]);
      }
      onDone(list.length);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
      setProgress(null);
    }
  }

  return (
    <Modal title="Add strips from this device" onClose={onClose} wide>
      <p className="text-sm text-ink-soft">These were saved in this browser. Pick the ones to share with {space.name}. The copies on your device stay.</p>
      <div className="mt-4 grid max-h-[50dvh] grid-cols-3 gap-3 overflow-y-auto sm:grid-cols-5">
        {local.map((s) => {
          const on = picked.has(s.id);
          return (
            <button
              key={s.id}
              onClick={() => setPicked((p) => (p.has(s.id) ? (p.delete(s.id), new Set(p)) : new Set(p).add(s.id)))}
              className={`rounded-xl p-2 transition ${on ? "bg-rose-soft shadow-[inset_0_0_0_2px_var(--color-rose)]" : "bg-paper"}`}
              aria-pressed={on}
            >
              <img src={urls[s.id]} alt="" className="mx-auto max-h-40" />
            </button>
          );
        })}
      </div>
      {err && <p className="mt-3 text-sm font-semibold text-rose-deep">{err}</p>}
      <button disabled={!picked.size || Boolean(progress)} onClick={go} className="btn btn-primary mt-4 w-full py-3">
        {progress ? (
          <>
            <Spinner /> {progress}
          </>
        ) : (
          `Share ${picked.size || ""} ${picked.size === 1 ? "strip" : "strips"}`
        )}
      </button>
    </Modal>
  );
}
