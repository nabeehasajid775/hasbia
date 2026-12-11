"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { localStripStore, type SavedStrip } from "@/lib/booth/store";

interface Loaded extends SavedStrip {
  url: string;
}

export default function Collection() {
  const [strips, setStrips] = useState<Loaded[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Loaded | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let urls: string[] = [];
    localStripStore
      .list()
      .then((list) => {
        const loaded = list.map((s) => ({ ...s, url: URL.createObjectURL(s.blob) }));
        urls = loaded.map((l) => l.url);
        setStrips(loaded);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not open your strips."));
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const groups = useMemo(() => groupByMonth(strips ?? []), [strips]);

  const remove = async (s: Loaded) => {
    await localStripStore.remove(s.id);
    URL.revokeObjectURL(s.url);
    setStrips((list) => (list ?? []).filter((x) => x.id !== s.id));
    setOpen(null);
    setConfirmDelete(false);
  };

  const share = async (s: Loaded) => {
    const file = new File([s.blob], `hasbia-${s.id.slice(0, 8)}.jpg`, { type: s.blob.type || "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "Our Hasbia strip" }).catch(() => undefined);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold sm:text-5xl">My strips</h1>
          <p className="mt-2 text-ink-soft">
            {strips && strips.length > 0
              ? `${strips.length} ${strips.length === 1 ? "strip" : "strips"} saved on this device.`
              : "Every strip you save shows up here."}
          </p>
        </div>
        <Link href="/booth" className="btn btn-primary px-6 py-3">
          New strip
        </Link>
      </div>

      {error && <p className="paper-card p-6 text-rose-deep">{error}</p>}

      {strips === null && !error && (
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[1/3] animate-pulse rounded-md bg-paper-deep" />
          ))}
        </div>
      )}

      {strips && strips.length === 0 && (
        <div className="paper-card mx-auto max-w-md p-10 text-center">
          <div className="mb-4 text-5xl" aria-hidden="true">
            🎞️
          </div>
          <h2 className="font-display text-2xl font-semibold">No strips yet</h2>
          <p className="mt-2 text-ink-soft">Take your first one. It only takes a few seconds and a good pose.</p>
          <Link href="/booth" className="btn btn-primary mt-6 px-6 py-3">
            Open the photobooth
          </Link>
        </div>
      )}

      {groups.map(([month, items]) => (
        <section key={month} className="mb-12">
          <h2 className="mb-5 font-display text-xl font-semibold text-ink-soft">{month}</h2>
          <div className="columns-2 gap-6 sm:columns-3 lg:columns-4">
            {items.map((s, i) => (
              <button
                key={s.id}
                onClick={() => {
                  setOpen(s);
                  setConfirmDelete(false);
                }}
                className="group relative mb-8 block w-full break-inside-avoid transition hover:z-10 hover:-translate-y-1"
                style={{ rotate: `${[-2, 1.5, -1, 2.2][i % 4]}deg` }}
              >
                <span className="tape -top-3 left-1/2 z-10 -translate-x-1/2 rotate-[-4deg]" aria-hidden="true" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={s.url}
                  alt={s.caption ? `Strip: ${s.caption}` : "Photo strip"}
                  className="w-full rounded-[4px] shadow-paper transition group-hover:shadow-lift"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        </section>
      ))}

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4 backdrop-blur-sm"
          onClick={() => setOpen(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Strip"
        >
          <div
            className="animate-rise flex max-h-full w-full max-w-3xl flex-col items-center gap-5 sm:flex-row sm:items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.url} alt="" className="max-h-[70vh] w-auto max-w-full rounded-md shadow-lift sm:max-h-[85vh]" />
            <div className="paper-card w-full space-y-3 p-5 sm:w-64">
              <p className="font-display text-xl font-semibold">{open.caption || "Untitled strip"}</p>
              <p className="text-sm text-ink-soft">
                {new Date(open.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              </p>
              <a href={open.url} download={`hasbia-${open.id.slice(0, 8)}.jpg`} className="btn btn-primary w-full py-2.5">
                Download
              </a>
              <button onClick={() => share(open)} className="btn btn-ghost w-full py-2.5">
                Share
              </button>
              {confirmDelete ? (
                <div className="flex gap-2">
                  <button onClick={() => remove(open)} className="btn flex-1 bg-ink py-2.5 text-sm text-white">
                    Yes, delete
                  </button>
                  <button onClick={() => setConfirmDelete(false)} className="btn btn-ghost flex-1 py-2.5 text-sm">
                    Keep
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="w-full py-1 text-sm font-semibold text-ink-faint hover:text-rose-deep"
                >
                  Delete strip
                </button>
              )}
              <button onClick={() => setOpen(null)} className="w-full py-1 text-sm font-semibold text-ink-soft">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function groupByMonth(strips: Loaded[]): [string, Loaded[]][] {
  const map = new Map<string, Loaded[]>();
  for (const s of strips) {
    const key = new Date(s.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const list = map.get(key) ?? [];
    list.push(s);
    map.set(key, list);
  }
  return Array.from(map.entries());
}
