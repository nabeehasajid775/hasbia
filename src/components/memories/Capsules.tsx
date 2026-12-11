"use client";

import { useState } from "react";
import { Modal } from "@/components/room/Modal";
import { Spinner, inputClass } from "@/components/ui/form";
import { toLocalInput } from "@/lib/plans/events";
import { isOpen, untilText, type MemItem, type Teaser } from "@/lib/memories/model";
import { EmptyState, EntryView, Who, fmtWhen, nameOf, type Ctx } from "./shared";

type View = { id: string; author_id: string; title: string; note: string; unlock_at: string; open: boolean };
type Entry = Extract<MemItem, { kind: "capsule_entry" }>;

export function Capsules({
  ctx,
  items,
  teasers,
  onCreate,
  onAdd,
  onOpenItem,
}: {
  ctx: Ctx;
  items: MemItem[];
  teasers: Teaser[];
  onCreate: (title: string, note: string, unlockAt: string) => Promise<void>;
  onAdd: (capsuleId: string, text: string, file: File | null) => Promise<void>;
  onOpenItem: (id: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [addTo, setAddTo] = useState<View | null>(null);

  const views: View[] = [];
  for (const i of items) {
    if (i.kind !== "capsule" || !i.unlock_at) continue;
    views.push({ id: i.id, author_id: i.author_id, title: i.data.title, note: i.data.note, unlock_at: i.unlock_at, open: isOpen(i, ctx.now) });
  }
  for (const t of teasers) {
    if (t.kind !== "capsule" || views.some((v) => v.id === t.id)) continue;
    views.push({ id: t.id, author_id: t.author_id, title: t.title ?? "Time capsule", note: "", unlock_at: t.unlock_at, open: false });
  }
  const sealed = views.filter((v) => !v.open).sort((a, b) => a.unlock_at.localeCompare(b.unlock_at));
  const opened = views.filter((v) => v.open).sort((a, b) => b.unlock_at.localeCompare(a.unlock_at));
  const entriesOf = (id: string) => items.filter((i): i is Entry => i.kind === "capsule_entry" && i.parent_id === id);

  return (
    <div className="space-y-6">
      <div className="paper-card flex flex-wrap items-center gap-4 p-6">
        <span className="text-5xl">⏳</span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-semibold">Time capsules</h2>
          <p className="text-ink-soft">Everyone adds notes and photos. Nobody can see what&apos;s inside, not even the person who made it, until the day it opens.</p>
        </div>
        <button onClick={() => setCreating(true)} className="btn btn-primary px-5 py-3">
          + New capsule
        </button>
      </div>

      {!views.length && <EmptyState emoji="🫙" title="No capsules yet" body="Make one for next New Year, a birthday, or a year from today, and fill it together." />}

      {sealed.length > 0 && (
        <section>
          <h3 className="font-display text-lg font-semibold">Still sealed</h3>
          <ul className="mt-2 grid gap-3 md:grid-cols-2" data-testid="sealed-capsules">
            {sealed.map((v) => {
              const mine = entriesOf(v.id).filter((e) => e.author_id === ctx.me);
              const others = teasers.filter((t) => t.kind === "capsule_entry" && t.parent_id === v.id);
              const people = new Set([...mine.map((e) => e.author_id), ...others.map((t) => t.author_id)]);
              const total = mine.length + others.length;
              return (
                <li key={v.id} className="relative overflow-hidden rounded-[24px] bg-white p-5 shadow-paper" data-testid="capsule">
                  <span className="tape -top-2 right-8 rotate-[5deg]" aria-hidden="true" />
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">🔒 Opens {fmtWhen(v.unlock_at)}</p>
                  <h4 className="font-display mt-1 text-2xl font-semibold">{v.title}</h4>
                  {v.note && <p className="mt-1 text-sm text-ink-soft">{v.note}</p>}
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-soft">
                    <Who ctx={ctx} id={v.author_id} size={18} /> started by {nameOf(ctx, v.author_id)}
                  </p>
                  <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-paper px-4 py-3">
                    <span className="text-sm font-semibold" data-testid="capsule-count">
                      {total} thing{total === 1 ? "" : "s"} inside{people.size ? ` from ${people.size} ${people.size === 1 ? "person" : "people"}` : ""}
                    </span>
                    <span className="text-sm font-bold tabular-nums text-rose-deep">in {untilText(v.unlock_at, ctx.now)}</span>
                  </div>
                  {mine.length > 0 && (
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer font-semibold text-ink-soft">What you put in ({mine.length})</summary>
                      <ul className="mt-2 space-y-1.5">
                        {mine.map((e) => (
                          <li key={e.id}>
                            <button onClick={() => onOpenItem(e.id)} className="w-full truncate rounded-xl bg-paper px-3 py-1.5 text-left hover:bg-paper-deep">
                              {e.data.path ? "📷 " : "📝 "}
                              {e.data.text || "Photo"}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <button onClick={() => setAddTo(v)} className="btn btn-ghost mt-4 w-full py-2.5">
                    ✨ Add something
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {opened.map((v) => {
        const entries = entriesOf(v.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
        return (
          <section key={v.id} className="paper-card p-6" data-testid="opened-capsule">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">🎉 Opened {fmtWhen(v.unlock_at)}</p>
            <h3 className="font-display mt-1 text-2xl font-semibold">{v.title}</h3>
            {v.note && <p className="mt-1 text-ink-soft">{v.note}</p>}
            <ul className="mt-4 columns-1 gap-3 sm:columns-2 lg:columns-3">
              {entries.map((e) => (
                <li key={e.id} className="mb-3 break-inside-avoid">
                  <button onClick={() => onOpenItem(e.id)} className="block w-full text-left">
                    <EntryView data={e.data} url={e.data.path ? ctx.urls[e.data.path] : undefined} />
                  </button>
                  <p className="mt-1 flex items-center gap-1.5 px-1 text-xs text-ink-soft">
                    <Who ctx={ctx} id={e.author_id} size={16} /> {nameOf(ctx, e.author_id)}
                  </p>
                </li>
              ))}
              {!entries.length && <li className="text-ink-soft">Nobody put anything in this one.</li>}
            </ul>
          </section>
        );
      })}

      {creating && <CapsuleCreator onClose={() => setCreating(false)} onCreate={onCreate} />}
      {addTo && <EntryComposer capsule={addTo} onClose={() => setAddTo(null)} onAdd={(t, f) => onAdd(addTo.id, t, f)} />}
    </div>
  );
}

function CapsuleCreator({ onClose, onCreate }: { onClose: () => void; onCreate: (title: string, note: string, unlockAt: string) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [when, setWhen] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    d.setHours(10, 0, 0, 0);
    return d.toISOString();
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal title="New time capsule" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          if (!title.trim()) return setErr("Give it a name.");
          if (new Date(when).getTime() <= Date.now() + 60_000) return setErr("Pick an opening time in the future.");
          setBusy(true);
          try {
            await onCreate(title.trim(), note.trim(), when);
            onClose();
          } catch (x) {
            setErr(x instanceof Error ? x.message : "Couldn't make it.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">Name</span>
          <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} className={inputClass} placeholder="Open on New Year 2028" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">A note on the lid (optional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} className={inputClass} placeholder="Write what you hope for us" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">Opens on</span>
          <input type="datetime-local" value={toLocalInput(new Date(when))} onChange={(e) => e.target.value && setWhen(new Date(e.target.value).toISOString())} className={inputClass} aria-label="Opens on" />
        </label>
        <p className="text-xs text-ink-soft">Everyone in the Space can add to it until then. After it opens, nothing more can go in.</p>
        {err && <p role="alert" className="rounded-2xl bg-rose-soft/70 px-4 py-2.5 text-sm font-semibold text-rose-deep">{err}</p>}
        <button className="btn btn-primary w-full py-3" disabled={busy}>
          {busy && <Spinner />} Bury the capsule
        </button>
      </form>
    </Modal>
  );
}

function EntryComposer({ capsule, onClose, onAdd }: { capsule: View; onClose: () => void; onAdd: (text: string, file: File | null) => Promise<void> }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal title={`Add to "${capsule.title}"`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          if (!text.trim() && !file) return setErr("Write something or add a photo.");
          setBusy(true);
          try {
            await onAdd(text.trim(), file);
            onClose();
          } catch (x) {
            setErr(x instanceof Error ? x.message : "Couldn't add it.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} rows={5} className={`${inputClass} resize-none`} placeholder="A note to your future selves…" aria-label="Capsule note" />
        <label className="flex cursor-pointer items-center gap-2 rounded-2xl bg-paper px-4 py-3 text-sm font-semibold text-ink-soft">
          📷 {file ? file.name : "Add a photo (optional)"}
          <input type="file" accept="image/*" className="sr-only" data-testid="capsule-photo-input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <p className="text-xs text-ink-soft">Sealed until {fmtWhen(capsule.unlock_at)}. You can see what you added; everyone else waits.</p>
        {err && <p role="alert" className="rounded-2xl bg-rose-soft/70 px-4 py-2.5 text-sm font-semibold text-rose-deep">{err}</p>}
        <button className="btn btn-primary w-full py-3" disabled={busy}>
          {busy && <Spinner />} Put it in
        </button>
      </form>
    </Modal>
  );
}
