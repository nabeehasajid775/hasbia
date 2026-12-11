"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Spinner } from "@/components/ui/form";
import { REACTIONS, type WallRow } from "@/lib/items/schemas";
import { Modal } from "./Modal";
import type { Comment, Reaction, RoomMember } from "./types";
import { WallCard } from "./WallCard";

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: s > 300 * 86400 ? "numeric" : undefined });
}

export function ItemSheet({
  item,
  url,
  me,
  canDelete,
  members,
  reactions,
  comments,
  onReact,
  onComment,
  onDeleteComment,
  onPin,
  onEdit,
  onDelete,
  onClose,
}: {
  item: WallRow;
  url?: string;
  me: string;
  canDelete: boolean;
  members: Map<string, RoomMember>;
  reactions: Reaction[];
  comments: Comment[];
  onReact: (emoji: string) => Promise<void>;
  onComment: (body: string) => Promise<void>;
  onDeleteComment: (id: string) => Promise<void>;
  onPin: () => Promise<void>;
  onEdit?: () => void;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const author = members.get(item.author_id);
  const label = { note: "Note", photo: "Photo", doodle: "Doodle", sticker: "Sticker", strip: "Photo strip" }[item.kind];

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal title={label} onClose={onClose} wide>
      <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
        <div className="flex justify-center">
          {item.kind === "photo" || item.kind === "strip" || item.kind === "doodle" ? (
            url ? (
              <img
                src={url}
                alt={"caption" in item.data ? item.data.caption : ""}
                className={`max-h-[50dvh] max-w-full shadow-lift sm:max-w-[300px] ${item.kind === "doodle" ? "rounded-xl bg-[#fffdf8]" : ""}`}
              />
            ) : (
              <div className="h-60 w-60 animate-pulse rounded-xl bg-paper" />
            )
          ) : (
            <div className="origin-top scale-90">
              <WallCard item={{ ...item, pinned_at: null }} reactions={[]} comments={0} />
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm text-ink-soft">
            {author && <Avatar person={{ display_name: author.name, color: author.color, avatar_url: author.avatar_url }} size={28} ring={false} />}
            <span>
              <b className="text-ink">{author?.name ?? "Someone who left"}</b> · {ago(item.created_at)}
            </span>
          </div>
          {"caption" in item.data && item.data.caption && <p className="font-display mt-3 text-xl">{item.data.caption}</p>}

          <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Reactions">
            {REACTIONS.map((e) => {
              const who = reactions.filter((r) => r.emoji === e);
              const mine = who.some((r) => r.user_id === me);
              return (
                <button
                  key={e}
                  onClick={() => run(`r${e}`, () => onReact(e))}
                  disabled={busy === `r${e}`}
                  aria-pressed={mine}
                  title={who.map((r) => members.get(r.user_id)?.name ?? "?").join(", ")}
                  className={`rounded-full px-3 py-1.5 text-base transition ${mine ? "bg-rose-soft shadow-[inset_0_0_0_2px_var(--color-rose)]" : "bg-paper hover:bg-paper-deep"}`}
                >
                  {e}
                  {who.length > 0 && <span className="ml-1 text-sm font-bold">{who.length}</span>}
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button onClick={() => run("pin", onPin)} disabled={busy === "pin"} className="btn btn-ghost px-4 py-2 text-sm">
              {busy === "pin" ? <Spinner /> : "📌"} {item.pinned_at ? "Unpin" : "Pin as a memory"}
            </button>
            {onEdit && (
              <button onClick={onEdit} className="btn btn-ghost px-4 py-2 text-sm">
                ✏️ Edit
              </button>
            )}
            {canDelete &&
              (confirmDelete ? (
                <span className="flex gap-1">
                  <button onClick={() => run("del", onDelete)} disabled={busy === "del"} className="btn bg-rose-deep px-4 py-2 text-sm text-white">
                    {busy === "del" && <Spinner />} Delete
                  </button>
                  <button onClick={() => setConfirmDelete(false)} className="btn btn-ghost px-4 py-2 text-sm">
                    Keep
                  </button>
                </span>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="btn btn-ghost px-4 py-2 text-sm text-rose-deep">
                  🗑 Remove
                </button>
              ))}
          </div>

          <h3 className="mt-6 text-sm font-bold">Comments</h3>
          <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto" data-testid="comments">
            {comments.map((c) => {
              const m = members.get(c.author_id);
              return (
                <li key={c.id} className="group flex gap-2">
                  {m && <Avatar person={{ display_name: m.name, color: m.color, avatar_url: m.avatar_url }} size={26} ring={false} />}
                  <div className="min-w-0 flex-1 rounded-2xl bg-paper px-3 py-2">
                    <p className="text-xs text-ink-faint">
                      <b className="text-ink-soft">{m?.name ?? "Someone"}</b> · {ago(c.created_at)}
                      {c.author_id === me && (
                        <button onClick={() => run(`c${c.id}`, () => onDeleteComment(c.id))} className="ml-2 font-bold text-rose-deep opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                          delete
                        </button>
                      )}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
                  </div>
                </li>
              );
            })}
            {!comments.length && <li className="text-sm text-ink-faint">No comments yet. Say something nice?</li>}
          </ul>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const text = body.trim();
              if (!text) return;
              run("comment", async () => {
                await onComment(text);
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
      </div>
    </Modal>
  );
}
