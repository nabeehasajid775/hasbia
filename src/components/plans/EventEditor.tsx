"use client";

import { useState } from "react";
import { Modal } from "@/components/room/Modal";
import { Spinner, inputClass } from "@/components/ui/form";
import { EVENT_KINDS, EVENT_KIND_KEYS, toLocalInput, type EventKind, type EventRow, type Plan } from "@/lib/plans/events";

export type EventDraft = {
  title: string;
  kind: EventKind;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  repeat_yearly: boolean;
  plan: Plan;
};

export function draftFrom(e?: Partial<EventRow>, day?: Date): EventDraft {
  const base = day ? new Date(day) : new Date();
  if (!e?.starts_at) {
    base.setHours(19, 0, 0, 0);
    if (!day) base.setDate(base.getDate() + 1);
  }
  return {
    title: e?.title ?? "",
    kind: e?.kind ?? "hangout",
    starts_at: e?.starts_at ?? base.toISOString(),
    ends_at: e?.ends_at ?? null,
    all_day: e?.all_day ?? false,
    repeat_yearly: e?.repeat_yearly ?? false,
    plan: e?.plan ?? { location: "", notes: "", link: "", checklist: [] },
  };
}

export function EventEditor({
  initial,
  editing,
  onSave,
  onDelete,
  onClose,
}: {
  initial: EventDraft;
  editing: boolean;
  onSave: (d: EventDraft) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}) {
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [newItem, setNewItem] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const start = new Date(d.starts_at);
  const set = (patch: Partial<EventDraft>) => setD((x) => ({ ...x, ...patch }));
  const setPlan = (patch: Partial<Plan>) => setD((x) => ({ ...x, plan: { ...x.plan, ...patch } }));
  const addItem = () => {
    const text = newItem.trim();
    if (!text) return;
    setPlan({ checklist: [...d.plan.checklist, { text, done: false }] });
    setNewItem("");
  };

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal title={editing ? "Edit plan" : "New plan"} onClose={onClose} wide>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!d.title.trim()) return setErr("Give it a name.");
          if (d.ends_at && new Date(d.ends_at) < start) return setErr("The end is before the start.");
          void run("save", () => onSave({ ...d, title: d.title.trim() }));
        }}
      >
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of plan">
          {EVENT_KIND_KEYS.map((k) => (
            <button
              type="button"
              key={k}
              role="radio"
              aria-checked={d.kind === k}
              onClick={() => set({ kind: k, repeat_yearly: k === "birthday" || k === "anniversary" ? true : d.repeat_yearly, all_day: k === "birthday" || k === "anniversary" ? true : d.all_day })}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${d.kind === k ? "bg-ink text-white" : "bg-paper text-ink-soft hover:bg-paper-deep"}`}
            >
              {EVENT_KINDS[k].emoji} {EVENT_KINDS[k].label}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">What&apos;s the plan?</span>
          <input autoFocus value={d.title} onChange={(e) => set({ title: e.target.value.slice(0, 120) })} className={inputClass} placeholder="Pizza and a movie at mine" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">{d.all_day ? "Date" : "Starts"}</span>
            <input
              type={d.all_day ? "date" : "datetime-local"}
              required
              value={toLocalInput(start, d.all_day)}
              onChange={(e) => {
                if (!e.target.value) return;
                const v = d.all_day ? new Date(`${e.target.value}T00:00`) : new Date(e.target.value);
                set({ starts_at: v.toISOString() });
              }}
              className={inputClass}
              aria-label={d.all_day ? "Date" : "Starts"}
            />
          </label>
          {!d.all_day && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Ends (optional)</span>
              <input
                type="datetime-local"
                value={d.ends_at ? toLocalInput(new Date(d.ends_at)) : ""}
                onChange={(e) => set({ ends_at: e.target.value ? new Date(e.target.value).toISOString() : null })}
                className={inputClass}
              />
            </label>
          )}
        </div>
        <div className="flex flex-wrap gap-4 text-sm font-semibold text-ink-soft">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={d.all_day} onChange={(e) => set({ all_day: e.target.checked, ends_at: null })} className="h-4 w-4 accent-[var(--color-rose)]" /> All day
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={d.repeat_yearly} onChange={(e) => set({ repeat_yearly: e.target.checked })} className="h-4 w-4 accent-[var(--color-rose)]" /> Every year
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Where</span>
            <input value={d.plan.location} onChange={(e) => setPlan({ location: e.target.value.slice(0, 200) })} className={inputClass} placeholder="Optional" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold">Link</span>
            <input value={d.plan.link} onChange={(e) => setPlan({ link: e.target.value.slice(0, 500) })} className={inputClass} placeholder="Tickets, menu, map…" />
          </label>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">Notes</span>
          <textarea rows={2} value={d.plan.notes} onChange={(e) => setPlan({ notes: e.target.value.slice(0, 2000) })} className={inputClass} />
        </label>
        <div>
          <span className="mb-1.5 block text-sm font-bold">To-do for this plan</span>
          <ul className="space-y-1.5">
            {d.plan.checklist.map((c, i) => (
              <li key={i} className="flex items-center gap-2 rounded-xl bg-paper px-3 py-2">
                <input
                  type="checkbox"
                  checked={c.done}
                  onChange={() => setPlan({ checklist: d.plan.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })}
                  className="h-4 w-4 accent-[var(--color-rose)]"
                  aria-label={c.text}
                />
                <span className={`flex-1 text-sm ${c.done ? "text-ink-faint line-through" : ""}`}>{c.text}</span>
                <button type="button" onClick={() => setPlan({ checklist: d.plan.checklist.filter((_, j) => j !== i) })} className="text-ink-faint hover:text-rose-deep" aria-label={`Remove ${c.text}`}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <input
              value={newItem}
              onChange={(e) => setNewItem(e.target.value.slice(0, 200))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addItem();
                }
              }}
              placeholder="Book a table, bring snacks…"
              aria-label="New to-do"
              className={`${inputClass} py-2 text-sm`}
            />
            <button
              type="button"
              onClick={addItem}
              className="btn btn-ghost shrink-0 px-4 py-2 text-sm"
            >
              Add
            </button>
          </div>
        </div>
        {err && <p role="alert" className="rounded-2xl bg-rose-soft/70 px-4 py-2.5 text-sm font-semibold text-rose-deep">{err}</p>}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary px-6 py-3" disabled={busy === "save"}>
            {busy === "save" && <Spinner />} {editing ? "Save plan" : "Add to calendar"}
          </button>
          {onDelete &&
            (confirmDel ? (
              <button type="button" onClick={() => run("del", onDelete)} className="btn bg-rose-deep px-5 py-3 text-white">
                {busy === "del" && <Spinner />} Delete for everyone
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmDel(true)} className="btn btn-ghost px-5 py-3 text-rose-deep">
                Delete
              </button>
            ))}
        </div>
      </form>
    </Modal>
  );
}
