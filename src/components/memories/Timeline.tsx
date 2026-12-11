"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Modal } from "@/components/room/Modal";
import { Spinner, inputClass } from "@/components/ui/form";
import { NOTE_COLORS } from "@/lib/items/schemas";
import { EVENT_KINDS, nextOccurrence, type EventRow } from "@/lib/plans/events";
import { fromYmd, isOpen, ymd, type MemItem } from "@/lib/memories/model";
import { EmptyState, Thumb, Who, fmtDay, nameOf, type Ctx } from "./shared";

type Entry =
  | { key: string; date: Date; type: "item"; item: MemItem }
  | { key: string; date: Date; type: "event"; event: EventRow }
  | { key: string; date: Date; type: "capsule"; item: Extract<MemItem, { kind: "capsule" }>; count: number };

type Filter = "all" | "photos" | "notes" | "letters" | "plans";
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["photos", "📷 Photos"],
  ["notes", "📝 Notes"],
  ["letters", "💌 Letters & capsules"],
  ["plans", "🗓️ Plans done"],
];

export type Occasion = { event: EventRow; at: Date; years: number | null };

/** Birthdays, anniversaries and occasions in the next 60 days. */
export function upcomingOccasions(events: EventRow[], now: Date): Occasion[] {
  const limit = now.getTime() + 60 * 86400_000;
  return events
    .filter((e) => e.repeat_yearly || e.kind === "occasion" || e.kind === "birthday" || e.kind === "anniversary")
    .map((e) => {
      const at = nextOccurrence(e, now);
      const first = new Date(e.starts_at);
      const years = e.repeat_yearly ? at.getFullYear() - first.getFullYear() : null;
      return { event: e, at, years: years && years > 0 ? years : null };
    })
    .filter((o) => o.at.getTime() >= now.getTime() - 86400_000 && o.at.getTime() <= limit)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

function daysUntil(d: Date, now: Date) {
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const b = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((b - a) / 86400_000);
}

export function Timeline({
  ctx,
  spaceId,
  items,
  events,
  onOpen,
  onAddPhoto,
  onAddNote,
  onWriteFor,
}: {
  ctx: Ctx;
  spaceId: string;
  items: MemItem[];
  events: EventRow[];
  onOpen: (id: string) => void;
  onAddPhoto: (file: File, caption: string, date: string) => Promise<void>;
  onAddNote: (text: string, color: string, date: string) => Promise<void>;
  onWriteFor: (o: Occasion) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const now = useMemo(() => new Date(ctx.now), [ctx.now]);
  const today = ymd(now);

  const entries = useMemo(() => {
    const out: Entry[] = [];
    const entryCount = new Map<string, number>();
    for (const i of items) if (i.kind === "capsule_entry" && i.parent_id) entryCount.set(i.parent_id, (entryCount.get(i.parent_id) ?? 0) + 1);
    for (const i of items) {
      if (i.kind === "photo" || i.kind === "strip" || i.kind === "doodle" || i.kind === "note") out.push({ key: i.id, date: fromYmd(i.happened_on), type: "item", item: i });
      else if (i.kind === "letter" && isOpen(i, ctx.now)) out.push({ key: i.id, date: i.unlock_at ? new Date(i.unlock_at) : fromYmd(i.happened_on), type: "item", item: i });
      else if (i.kind === "capsule" && isOpen(i, ctx.now)) out.push({ key: i.id, date: new Date(i.unlock_at ?? i.created_at), type: "capsule", item: i, count: entryCount.get(i.id) ?? 0 });
      else if (i.kind === "bucket" && i.data.done_at) out.push({ key: i.id, date: new Date(i.data.done_at), type: "item", item: i });
    }
    for (const e of events) {
      const start = new Date(e.starts_at);
      if (e.repeat_yearly) continue;
      if (e.done_at || start.getTime() < ctx.now) out.push({ key: e.id, date: e.done_at && start.getTime() > ctx.now ? new Date(e.done_at) : start, type: "event", event: e });
    }
    return out.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [items, events, ctx.now]);

  const shown = entries.filter((x) => {
    if (filter === "all") return true;
    if (filter === "plans") return x.type === "event" || (x.type === "item" && x.item.kind === "bucket");
    if (filter === "letters") return x.type === "capsule" || (x.type === "item" && x.item.kind === "letter");
    if (x.type !== "item") return false;
    if (filter === "photos") return ["photo", "strip", "doodle"].includes(x.item.kind);
    return x.item.kind === "note";
  });

  const groups: { label: string; list: Entry[] }[] = [];
  for (const e of shown) {
    const label = e.date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.list.push(e);
    else groups.push({ label, list: [e] });
  }

  const onThisDay = entries.filter((e) => e.date.getMonth() === now.getMonth() && e.date.getDate() === now.getDate() && e.date.getFullYear() < now.getFullYear());
  const occasions = upcomingOccasions(events, now);

  return (
    <div className="space-y-6">
      {/* Occasions */}
      <section className="rounded-[24px] bg-white/70 p-5" data-testid="occasions">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold">Coming up to celebrate</h3>
          <Link href={`/s/${spaceId}/plans`} className="text-sm font-semibold text-rose-deep hover:underline">
            Add in Plans →
          </Link>
        </div>
        {occasions.length ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {occasions.slice(0, 6).map((o) => {
              const n = daysUntil(o.at, now);
              return (
                <li key={o.event.id} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2.5 shadow-paper">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: EVENT_KINDS[o.event.kind].color }}>
                    {EVENT_KINDS[o.event.kind].emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">
                      {o.event.title}
                      {o.years && o.event.kind === "anniversary" && ` · ${o.years} year${o.years > 1 ? "s" : ""}`}
                      {o.years && o.event.kind === "birthday" && ` · turns ${o.years}`}
                    </span>
                    <span className="block text-xs text-ink-soft">{n <= 0 ? "Today! 🎉" : n === 1 ? "Tomorrow" : `In ${n} days`} · {fmtDay(o.at)}</span>
                  </span>
                  {n > 0 && (
                    <button onClick={() => onWriteFor(o)} className="btn btn-ghost shrink-0 px-3 py-1.5 text-xs">
                      💌 Write for it
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ink-faint">No birthdays or anniversaries in the next two months. Add them in Plans and they&apos;ll show up here, with a nudge to write a letter that opens on the day.</p>
        )}
      </section>

      {onThisDay.length > 0 && (
        <section className="paper-card p-5" data-testid="on-this-day">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">On this day</p>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {onThisDay.map((e) => (
              <button key={e.key} onClick={() => e.type !== "event" && onOpen(e.key)} className="w-32 shrink-0 text-left">
                <span className="block aspect-square overflow-hidden rounded-xl shadow-paper">
                  {e.type === "event" ? <span className="grid h-full place-items-center bg-paper text-3xl">{EVENT_KINDS[e.event.kind].emoji}</span> : <Thumb item={e.item} url={"path" in e.item.data && e.item.data.path ? ctx.urls[e.item.data.path] : undefined} />}
                </span>
                <span className="mt-1 block text-xs text-ink-soft">{now.getFullYear() - e.date.getFullYear()} year{now.getFullYear() - e.date.getFullYear() > 1 ? "s" : ""} ago</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setAdding(true)} className="btn btn-primary px-5 py-2.5">
          + Add a memory
        </button>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {FILTERS.map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k} className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold ${filter === k ? "bg-ink text-white" : "bg-white/80 text-ink-soft"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {!entries.length && (
        <EmptyState emoji="📖" title="Your story starts here" body="Photos and notes from the Room, booth strips, opened letters, finished plans and bucket-list wins all collect here by date. Add an old favourite photo to get going." />
      )}
      {entries.length > 0 && !shown.length && <p className="text-ink-soft">Nothing here for that filter yet.</p>}

      <div className="space-y-8" data-testid="timeline">
        {groups.map((g) => (
          <section key={g.label}>
            <h3 className="font-display sticky top-0 z-10 -mx-1 mb-3 bg-gradient-to-b from-[var(--color-paper)] to-transparent px-1 py-1 text-xl font-semibold">{g.label}</h3>
            <ul className="relative space-y-3 border-l-2 border-dashed border-rose/30 pl-5">
              {g.list.map((e) => (
                <li key={e.key} className="relative">
                  <span className="absolute -left-[27px] top-4 h-3 w-3 rounded-full border-2 border-white bg-rose" aria-hidden="true" />
                  <TimelineCard e={e} ctx={ctx} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {adding && <AddMemory today={today} onClose={() => setAdding(false)} onAddPhoto={onAddPhoto} onAddNote={onAddNote} />}
    </div>
  );
}

function TimelineCard({ e, ctx, onOpen }: { e: Entry; ctx: Ctx; onOpen: (id: string) => void }) {
  const day = fmtDay(e.date);
  if (e.type === "event") {
    const k = EVENT_KINDS[e.event.kind];
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-white/80 px-4 py-3 shadow-paper" data-testid="timeline-entry">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: k.color }}>
          {k.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{e.event.title}</span>
          <span className="block text-xs text-ink-soft">
            {day} · {e.event.done_at ? "done ✓" : k.label.toLowerCase()}
            {e.event.plan.location && ` · ${e.event.plan.location}`}
          </span>
        </span>
      </div>
    );
  }
  const it = e.item;
  const url = "path" in it.data && it.data.path ? ctx.urls[it.data.path] : undefined;
  let title = "";
  let sub = "";
  if (it.kind === "photo" || it.kind === "strip") title = it.data.caption || (it.kind === "strip" ? "Photo strip" : "Photo");
  else if (it.kind === "doodle") title = "Doodle";
  else if (it.kind === "note") title = it.data.text;
  else if (it.kind === "letter") {
    title = it.data.title || "A letter";
    sub = `from ${nameOf(ctx, it.author_id)}`;
  } else if (it.kind === "bucket") {
    title = `Bucket list: ${it.data.text}`;
    sub = "done together";
  } else if (it.kind === "capsule") title = it.data.title;
  if (e.type === "capsule") sub = `time capsule opened · ${e.count} thing${e.count === 1 ? "" : "s"} inside`;
  const clickable = it.kind !== "bucket";
  const inner = (
    <>
      <span className={`block shrink-0 overflow-hidden rounded-xl ${it.kind === "photo" || it.kind === "strip" ? "h-20 w-20 sm:h-24 sm:w-24" : "h-14 w-14"}`}>
        <Thumb item={it} url={url} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block font-bold">{title}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft">
          <Who ctx={ctx} id={it.author_id} size={18} /> {day}
          {sub && ` · ${sub}`}
          {it.pinned_at && " · 📌"}
        </span>
      </span>
    </>
  );
  return clickable ? (
    <button onClick={() => onOpen(it.id)} className="flex w-full items-center gap-3 rounded-2xl bg-white px-3 py-3 text-left shadow-paper transition hover:-translate-y-0.5 hover:shadow-lift" data-testid="timeline-entry">
      {inner}
    </button>
  ) : (
    <div className="flex items-center gap-3 rounded-2xl bg-white px-3 py-3 shadow-paper" data-testid="timeline-entry">
      {inner}
    </div>
  );
}

function AddMemory({
  today,
  onClose,
  onAddPhoto,
  onAddNote,
}: {
  today: string;
  onClose: () => void;
  onAddPhoto: (file: File, caption: string, date: string) => Promise<void>;
  onAddNote: (text: string, color: string, date: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<"photo" | "note">("photo");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [text, setText] = useState("");
  const [color, setColor] = useState<string>(NOTE_COLORS[0]);
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  return (
    <Modal title="Add a memory" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          if (mode === "photo" && !file) return setErr("Pick a photo first.");
          if (mode === "note" && !text.trim()) return setErr("Write something first.");
          setBusy(true);
          try {
            if (mode === "photo") await onAddPhoto(file!, caption.trim(), date);
            else await onAddNote(text.trim(), color, date);
            onClose();
          } catch (x) {
            setErr(x instanceof Error ? x.message : "Couldn't save that.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="flex gap-1.5" role="tablist">
          {(["photo", "note"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${mode === m ? "bg-ink text-white" : "bg-paper text-ink-soft"}`}>
              {m === "photo" ? "📷 Photo" : "📝 Note"}
            </button>
          ))}
        </div>
        {mode === "photo" ? (
          <>
            <label className="grid aspect-[4/3] cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-ink/15 bg-paper text-ink-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <span>Tap to choose a photo</span>}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                data-testid="memory-photo-input"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setFile(f);
                  if (preview) URL.revokeObjectURL(preview);
                  setPreview(f ? URL.createObjectURL(f) : null);
                }}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Caption</span>
              <input value={caption} onChange={(e) => setCaption(e.target.value.slice(0, 140))} className={inputClass} placeholder="Our first trip to the sea" />
            </label>
          </>
        ) : (
          <>
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">What happened?</span>
              <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 280))} rows={4} className={`${inputClass} resize-none`} style={{ background: color }} placeholder="The night we got lost and found the best noodles…" />
            </label>
            <div className="flex gap-2">
              {NOTE_COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Colour ${c}`} aria-pressed={color === c} className={`h-8 w-8 rounded-full border border-ink/10 ${color === c ? "ring-2 ring-ink ring-offset-2" : ""}`} style={{ background: c }} />
              ))}
            </div>
          </>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-bold">When did it happen?</span>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={inputClass} aria-label="When did it happen?" required />
        </label>
        {err && <p role="alert" className="rounded-2xl bg-rose-soft/70 px-4 py-2.5 text-sm font-semibold text-rose-deep">{err}</p>}
        <button className="btn btn-primary w-full py-3" disabled={busy}>
          {busy && <Spinner />} Save to our timeline
        </button>
      </form>
    </Modal>
  );
}
