"use client";

import { useState } from "react";
import { Spinner } from "@/components/ui/form";
import type { MemItem } from "@/lib/memories/model";
import { EmptyState, Thumb, nameOf, type Ctx } from "./shared";

type Coll = Extract<MemItem, { kind: "collection" }>;
const EMOJIS = ["📁", "✈️", "🎂", "🌙", "🍜", "🎄", "🌸", "🏖️", "🎮", "💞"];

export function Collections({
  ctx,
  collections,
  byId,
  onCreate,
  onRemove,
  onDelete,
  onOpenItem,
}: {
  ctx: Ctx;
  collections: Coll[];
  byId: Map<string, MemItem>;
  onCreate: (title: string, emoji: string) => Promise<void>;
  onRemove: (collId: string, itemId: string) => Promise<void>;
  onDelete: (c: Coll) => Promise<void>;
  onOpenItem: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = collections.find((c) => c.id === openId);
  const urlOf = (i: MemItem) => ("path" in i.data && i.data.path ? ctx.urls[i.data.path] : undefined);

  if (open) {
    const list = open.data.item_ids.map((id) => byId.get(id)).filter((x): x is MemItem => Boolean(x));
    return (
      <div className="space-y-4" data-testid="collection-view">
        <button onClick={() => setOpenId(null)} className="text-sm font-semibold text-ink-soft hover:text-ink">
          ← All collections
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-3xl font-semibold">
            {open.data.emoji} {open.data.title}
          </h2>
          <span className="text-sm text-ink-soft">
            {list.length} memor{list.length === 1 ? "y" : "ies"} · made by {nameOf(ctx, open.author_id)}
          </span>
          {(open.author_id === ctx.me || ctx.isOwner) && (
            <button
              onClick={async () => {
                await onDelete(open);
                setOpenId(null);
              }}
              className="ml-auto text-sm font-semibold text-rose-deep hover:underline"
            >
              Delete collection
            </button>
          )}
        </div>
        {list.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {list.map((i) => (
              <li key={i.id} className="group relative">
                <button onClick={() => onOpenItem(i.id)} className="block aspect-square w-full overflow-hidden rounded-2xl shadow-paper">
                  <Thumb item={i} url={urlOf(i)} />
                </button>
                <button onClick={() => onRemove(open.id, i.id)} aria-label="Remove from collection" className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-sm opacity-0 shadow transition group-hover:opacity-100 focus:opacity-100">
                  ✕
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState emoji="🗂️" title="Nothing in here yet" body="Open any memory on the timeline and tap this collection's name to add it." />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form
        className="flex flex-wrap items-center gap-2 rounded-[24px] bg-white/70 p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return;
          setBusy(true);
          try {
            await onCreate(title.trim(), emoji);
            setTitle("");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="flex gap-1">
          {EMOJIS.map((x) => (
            <button key={x} type="button" onClick={() => setEmoji(x)} aria-pressed={emoji === x} className={`grid h-9 w-9 place-items-center rounded-full text-lg ${emoji === x ? "bg-ink/10 ring-2 ring-ink" : "hover:bg-paper"}`}>
              {x}
            </button>
          ))}
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 60))} placeholder="Summer 2026, Our trips, Food we loved…" aria-label="New collection name" className="min-w-0 flex-1 rounded-full bg-white px-5 py-2.5 shadow-paper outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]" />
        <button disabled={!title.trim() || busy} className="btn btn-primary px-5 py-2.5">
          {busy ? <Spinner /> : "Create"}
        </button>
      </form>

      {collections.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="collections">
          {collections.map((c) => {
            const list = c.data.item_ids.map((id) => byId.get(id)).filter((x): x is MemItem => Boolean(x));
            return (
              <li key={c.id}>
                <button onClick={() => setOpenId(c.id)} className="block w-full rounded-[24px] bg-white p-4 text-left shadow-paper transition hover:-translate-y-0.5 hover:shadow-lift">
                  <span className="grid aspect-[2/1] grid-cols-4 gap-1 overflow-hidden rounded-xl bg-paper">
                    {list.slice(0, 4).map((i) => (
                      <span key={i.id} className="block overflow-hidden">
                        <Thumb item={i} url={urlOf(i)} />
                      </span>
                    ))}
                    {!list.length && <span className="col-span-4 grid place-items-center text-4xl">{c.data.emoji}</span>}
                  </span>
                  <span className="font-display mt-3 block text-lg font-semibold">
                    {c.data.emoji} {c.data.title}
                  </span>
                  <span className="text-sm text-ink-soft">
                    {list.length} memor{list.length === 1 ? "y" : "ies"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState emoji="🗂️" title="No collections yet" body="Group memories into albums like “Trips” or “Firsts”. Anyone in the Space can add to them." />
      )}
    </div>
  );
}
