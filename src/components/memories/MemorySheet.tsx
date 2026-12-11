"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { Modal } from "@/components/room/Modal";
import { Spinner } from "@/components/ui/form";
import { REACTIONS } from "@/lib/items/schemas";
import { isOpen, type Comment, type MemItem, type Reaction } from "@/lib/memories/model";
import { EntryView, LetterPaper, Who, fmtDay, fmtWhen, nameOf, type Ctx } from "./shared";
import { fromYmd } from "@/lib/memories/model";

const LABEL: Record<MemItem["kind"], string> = {
  photo: "Photo",
  strip: "Photo strip",
  doodle: "Doodle",
  note: "Note",
  letter: "Letter",
  capsule: "Time capsule",
  capsule_entry: "From the capsule",
  collection: "Collection",
  bucket: "Bucket list",
};

export type SheetApi = {
  react: (itemId: string, emoji: string) => Promise<void>;
  comment: (itemId: string, body: string) => Promise<void>;
  deleteComment: (id: string) => Promise<void>;
  togglePin: (it: MemItem) => Promise<void>;
  setDate: (it: MemItem, ymd: string) => Promise<void>;
  deleteItem: (it: MemItem) => Promise<void>;
  toggleInCollection: (collId: string, itemId: string) => Promise<void>;
};

export function MemorySheet({
  item,
  ctx,
  reactions,
  comments,
  collections,
  api,
  onClose,
}: {
  item: MemItem;
  ctx: Ctx;
  reactions: Reaction[];
  comments: Comment[];
  collections: Extract<MemItem, { kind: "collection" }>[];
  api: SheetApi;
  onClose: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [date, setDate] = useState(item.happened_on);
  const mine = item.author_id === ctx.me;
  const canDelete = mine || ctx.isOwner;
  const url = "path" in item.data && item.data.path ? ctx.urls[item.data.path] : undefined;
  const sealed = !isOpen(item, ctx.now);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  }

  const to = item.audience?.length ? item.audience.map((id) => nameOf(ctx, id)).join(", ") : "everyone";

  return (
    <Modal title={LABEL[item.kind]} onClose={onClose} wide>
      <div className="space-y-5">
        {/* The memory itself */}
        {item.kind === "letter" ? (
          <LetterPaper data={item.data} from={nameOf(ctx, item.author_id)} to={to}>
            {sealed && <p className="mt-4 rounded-xl bg-white/70 px-3 py-2 text-sm font-semibold text-ink-soft">🔒 Sealed. Only you can read it until {fmtWhen(item.unlock_at!)}.</p>}
          </LetterPaper>
        ) : item.kind === "note" ? (
          <div className="mx-auto max-w-sm rounded-md p-6 shadow-paper" style={{ background: item.data.color }}>
            <p className="font-display whitespace-pre-wrap text-xl">{item.data.text}</p>
          </div>
        ) : item.kind === "capsule_entry" ? (
          <EntryView data={item.data} url={url} />
        ) : item.kind === "photo" || item.kind === "strip" || item.kind === "doodle" ? (
          <div className="flex justify-center">
            {url ? <img src={url} alt={"caption" in item.data ? item.data.caption : "Doodle"} className="max-h-[55dvh] max-w-full rounded-xl shadow-lift" /> : <div className="h-64 w-64 animate-pulse rounded-xl bg-paper" />}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <Who ctx={ctx} id={item.author_id} size={28} />
          <span>
            <b className="text-ink">{nameOf(ctx, item.author_id)}</b> · {fmtDay(fromYmd(item.happened_on))}
          </span>
        </div>
        {"caption" in item.data && item.data.caption && <p className="font-display text-xl">{item.data.caption}</p>}

        {!sealed && (
          <div className="flex flex-wrap gap-1.5" aria-label="Reactions">
            {REACTIONS.map((e) => {
              const who = reactions.filter((r) => r.emoji === e);
              const minePressed = who.some((r) => r.user_id === ctx.me);
              return (
                <button
                  key={e}
                  onClick={() => run(`r${e}`, () => api.react(item.id, e))}
                  disabled={busy === `r${e}`}
                  aria-pressed={minePressed}
                  title={who.map((r) => nameOf(ctx, r.user_id)).join(", ")}
                  className={`rounded-full px-3 py-1.5 text-base transition ${minePressed ? "bg-rose-soft shadow-[inset_0_0_0_2px_var(--color-rose)]" : "bg-paper hover:bg-paper-deep"}`}
                >
                  {e}
                  {who.length > 0 && <span className="ml-1 text-sm font-bold">{who.length}</span>}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-2">
          {item.kind !== "capsule_entry" && (
            <button onClick={() => run("pin", () => api.togglePin(item))} disabled={busy === "pin" || sealed} className="btn btn-ghost px-4 py-2 text-sm">
              {busy === "pin" ? <Spinner /> : "📌"} {item.pinned_at ? "Unpin" : "Pin"}
            </button>
          )}
          {mine && (
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (date && date !== item.happened_on) void run("date", () => api.setDate(item, date));
              }}
            >
              <label className="text-xs font-bold text-ink-soft">
                When it happened
                <input type="date" value={date} max="2100-12-31" onChange={(e) => setDate(e.target.value)} className="mt-1 block rounded-full bg-paper px-3 py-1.5 text-sm text-ink" aria-label="When it happened" />
              </label>
              {date !== item.happened_on && (
                <button className="btn btn-ghost px-3 py-2 text-sm" disabled={busy === "date"}>
                  {busy === "date" ? <Spinner /> : "Save date"}
                </button>
              )}
            </form>
          )}
          {canDelete &&
            (confirmDel ? (
              <span className="flex gap-1">
                <button onClick={() => run("del", () => api.deleteItem(item))} disabled={busy === "del"} className="btn bg-rose-deep px-4 py-2 text-sm text-white">
                  {busy === "del" && <Spinner />} Delete for everyone
                </button>
                <button onClick={() => setConfirmDel(false)} className="btn btn-ghost px-4 py-2 text-sm">
                  Keep
                </button>
              </span>
            ) : (
              <button onClick={() => setConfirmDel(true)} className="btn btn-ghost px-4 py-2 text-sm text-rose-deep">
                🗑 Delete
              </button>
            ))}
        </div>

        {collections.length > 0 && !sealed && (
          <div>
            <h3 className="text-sm font-bold">In collections</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {collections.map((c) => {
                const inIt = c.data.item_ids.includes(item.id);
                return (
                  <button
                    key={c.id}
                    onClick={() => run(`c${c.id}`, () => api.toggleInCollection(c.id, item.id))}
                    aria-pressed={inIt}
                    className={`rounded-full px-3 py-1.5 text-sm font-semibold ${inIt ? "bg-ink text-white" : "bg-paper text-ink-soft hover:bg-paper-deep"}`}
                  >
                    {busy === `c${c.id}` ? <Spinner /> : inIt ? "✓" : "+"} {c.data.emoji} {c.data.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!sealed && (
          <div>
            <h3 className="text-sm font-bold">Comments</h3>
            <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto" data-testid="comments">
              {comments.map((c) => (
                <li key={c.id} className="group flex gap-2">
                  <Who ctx={ctx} id={c.author_id} size={26} />
                  <div className="min-w-0 flex-1 rounded-2xl bg-paper px-3 py-2">
                    <p className="text-xs text-ink-faint">
                      <b className="text-ink-soft">{nameOf(ctx, c.author_id)}</b>
                      {c.author_id === ctx.me && (
                        <button onClick={() => run(`d${c.id}`, () => api.deleteComment(c.id))} className="ml-2 font-bold text-rose-deep opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                          delete
                        </button>
                      )}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
                  </div>
                </li>
              ))}
              {!comments.length && <li className="text-sm text-ink-faint">No comments yet.</li>}
            </ul>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const text = body.trim();
                if (!text) return;
                void run("comment", async () => {
                  await api.comment(item.id, text);
                  setBody("");
                });
              }}
            >
              <input
                value={body}
                onChange={(e) => setBody(e.target.value.slice(0, 1000))}
                placeholder="Write a comment…"
                aria-label="Write a comment"
                className="min-w-0 flex-1 rounded-full bg-paper px-4 py-2.5 text-sm outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]"
              />
              <button disabled={!body.trim() || busy === "comment"} className="btn btn-primary px-4 py-2 text-sm">
                {busy === "comment" ? <Spinner /> : "Send"}
              </button>
            </form>
          </div>
        )}
      </div>
    </Modal>
  );
}
