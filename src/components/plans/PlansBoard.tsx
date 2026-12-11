"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { EVENT_KINDS, isUpcoming, nextOccurrence, occurrencesIn, parseEvent, type EventRow } from "@/lib/plans/events";
import { COST_LABEL, IDEAS, suggestFor, type Idea } from "@/lib/plans/ideas";
import { bucketData, type BucketData } from "@/lib/items/schemas";
import { Spinner } from "@/components/ui/form";
import { Countdown } from "./Countdown";
import { EventEditor, draftFrom, type EventDraft } from "./EventEditor";

export type BucketRow = { id: string; author_id: string; created_at: string; data: BucketData };
type Props = {
  spaceId: string;
  me: string;
  isOwner: boolean;
  vibe: string;
  names: Record<string, string>;
  initialEvents: EventRow[];
  initialBucket: BucketRow[];
};
type Tab = "calendar" | "bucket" | "ideas";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const fmtWhen = (d: Date, allDay: boolean) =>
  d.toLocaleString(undefined, allDay ? { weekday: "short", month: "short", day: "numeric" } : { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function PlansBoard(props: Props) {
  const { spaceId, me, isOwner } = props;
  const supabase = useMemo(() => createClient(), []);
  const [events, setEvents] = useState(props.initialEvents);
  const [bucket, setBucket] = useState(props.initialBucket);
  const [tab, setTab] = useState<Tab>("calendar");
  const [editor, setEditor] = useState<null | { draft: EventDraft; id?: string }>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const flash = useCallback((t: string) => {
    setToast(t);
    setTimeout(() => setToast((x) => (x === t ? null : x)), 3500);
  }, []);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Live sync with everyone else in the Space.
  useEffect(() => {
    const filter = `space_id=eq.${spaceId}`;
    const ch = supabase
      .channel(`plans:${spaceId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "events", filter }, (p) => {
        const e = parseEvent(p.new);
        setEvents((list) => (list.some((x) => x.id === e.id) ? list : [...list, e]));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "events", filter }, (p) => {
        const e = parseEvent(p.new);
        setEvents((list) => list.map((x) => (x.id === e.id ? e : x)));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "events" }, (p) => {
        const id = (p.old as { id?: string }).id;
        setEvents((list) => list.filter((x) => x.id !== id));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "items", filter }, (p) => {
        if (p.eventType === "DELETE") return;
        const r = p.new as { id: string; kind: string; author_id: string; created_at: string; data: unknown };
        if (r.kind !== "bucket") return;
        const d = bucketData.safeParse(r.data);
        if (!d.success) return;
        const row = { id: r.id, author_id: r.author_id, created_at: r.created_at, data: d.data };
        setBucket((list) => (list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? row : x)) : [...list, row]));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "items" }, (p) => {
        const id = (p.old as { id?: string }).id;
        setBucket((list) => list.filter((x) => x.id !== id));
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [supabase, spaceId]);

  // ---------- events ----------
  const upcoming = useMemo(
    () => events.filter((e) => isUpcoming(e, now)).sort((a, b) => nextOccurrence(a, now).getTime() - nextOccurrence(b, now).getTime()),
    [events, now],
  );
  const past = useMemo(
    () => events.filter((e) => !isUpcoming(e, now) && !e.repeat_yearly).sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
    [events, now],
  );

  async function saveEvent(d: EventDraft, id?: string) {
    const row = { title: d.title, kind: d.kind, starts_at: d.starts_at, ends_at: d.ends_at, all_day: d.all_day, repeat_yearly: d.repeat_yearly, plan: d.plan };
    if (id) {
      const { data, error } = await supabase.from("events").update(row).eq("id", id).select().single();
      if (error) throw new Error(error.message);
      const e = parseEvent(data);
      setEvents((list) => list.map((x) => (x.id === id ? e : x)));
    } else {
      const { data, error } = await supabase.from("events").insert({ ...row, space_id: spaceId, created_by: me }).select().single();
      if (error) throw new Error(error.message);
      const e = parseEvent(data);
      setEvents((list) => (list.some((x) => x.id === e.id) ? list : [...list, e]));
    }
    setEditor(null);
  }
  async function deleteEvent(id: string) {
    const { data, error } = await supabase.from("events").delete().eq("id", id).select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Only whoever made this plan, or the Space owner, can delete it.");
    setEvents((list) => list.filter((x) => x.id !== id));
    setEditor(null);
  }
  async function toggleDone(e: EventRow) {
    const done_at = e.done_at ? null : new Date().toISOString();
    setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, done_at } : x)));
    const { error } = await supabase.from("events").update({ done_at }).eq("id", e.id);
    if (error) flash(error.message);
  }
  async function toggleCheck(e: EventRow, i: number) {
    const plan = { ...e.plan, checklist: e.plan.checklist.map((c, j) => (j === i ? { ...c, done: !c.done } : c)) };
    setEvents((list) => list.map((x) => (x.id === e.id ? { ...x, plan } : x)));
    const { error } = await supabase.from("events").update({ plan }).eq("id", e.id);
    if (error) flash(error.message);
  }

  // ---------- bucket ----------
  async function addBucket(text: string, extra: Partial<BucketData> = {}) {
    const data = bucketData.parse({ text, ...extra });
    const { data: row, error } = await supabase.from("items").insert({ space_id: spaceId, author_id: me, kind: "bucket", data }).select("id, author_id, created_at").single();
    if (error) return flash(error.message);
    setBucket((list) => (list.some((x) => x.id === row.id) ? list : [...list, { ...row, data }]));
  }
  async function toggleBucket(b: BucketRow) {
    const data = { ...b.data, done_at: b.data.done_at ? null : new Date().toISOString(), done_by: b.data.done_at ? null : me };
    setBucket((list) => list.map((x) => (x.id === b.id ? { ...x, data } : x)));
    const { error } = await supabase.from("items").update({ data }).eq("id", b.id);
    if (error) flash(error.message);
  }
  async function deleteBucket(b: BucketRow) {
    const { error } = await supabase.from("items").delete().eq("id", b.id);
    if (error) return flash(error.message);
    setBucket((list) => list.filter((x) => x.id !== b.id));
  }

  function planIdea(idea: Idea) {
    const kind = idea.for === "date" ? "date_night" : "hangout";
    setEditor({ draft: { ...draftFrom({ kind }), title: idea.title, plan: { location: "", notes: "", link: "", checklist: idea.steps.map((t) => ({ text: t, done: false })), idea_id: idea.id } } });
  }

  const next = upcoming[0];
  const nextAt = next ? nextOccurrence(next, now) : null;

  return (
    <div className="space-y-6 pb-10">
      {/* Next up */}
      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="paper-card relative overflow-hidden p-6" data-testid="next-up">
          <span className="tape -top-2 left-8 rotate-[-4deg]" aria-hidden="true" />
          {next && nextAt ? (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">Next up</p>
              <h2 className="font-display mt-1 text-3xl font-semibold">
                {EVENT_KINDS[next.kind].emoji} {next.title}
              </h2>
              <p className="mt-1 text-ink-soft">
                {fmtWhen(nextAt, next.all_day)}
                {next.plan.location && ` · ${next.plan.location}`}
              </p>
              <div className="mt-4">
                <Countdown to={next.all_day ? new Date(nextAt.getFullYear(), nextAt.getMonth(), nextAt.getDate()) : nextAt} big />
              </div>
            </>
          ) : (
            <>
              <p className="text-4xl">🗓️</p>
              <h2 className="font-display mt-2 text-2xl font-semibold">Nothing planned yet</h2>
              <p className="mt-1 text-ink-soft">Add a date night, a hangout, or someone&apos;s birthday, and the countdown starts here.</p>
            </>
          )}
          <button onClick={() => setEditor({ draft: draftFrom() })} className="btn btn-primary mt-5 px-5 py-2.5">
            + New plan
          </button>
        </div>
        <div className="rounded-[24px] bg-white/70 p-5">
          <h3 className="font-display text-lg font-semibold">Coming up</h3>
          <ul className="mt-2 space-y-2" data-testid="upcoming">
            {upcoming.slice(next ? 1 : 0, 6).map((e) => (
              <li key={e.id}>
                <button onClick={() => setEditor({ draft: draftFrom(e), id: e.id })} className="flex w-full items-center gap-3 rounded-2xl bg-white px-3 py-2 text-left shadow-paper hover:bg-paper">
                  <span className="grid h-9 w-9 place-items-center rounded-xl text-lg" style={{ background: EVENT_KINDS[e.kind].color }}>
                    {EVENT_KINDS[e.kind].emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{e.title}</span>
                    <span className="block text-xs text-ink-soft">{fmtWhen(nextOccurrence(e, now), e.all_day)}</span>
                  </span>
                  <span className="text-xs font-semibold text-ink-faint">
                    <Countdown to={nextOccurrence(e, now)} />
                  </span>
                </button>
              </li>
            ))}
            {upcoming.length <= (next ? 1 : 0) && <li className="text-sm text-ink-faint">Nothing else on the calendar.</li>}
          </ul>
        </div>
      </section>

      {/* Tabs */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist">
        {(
          [
            ["calendar", "🗓️ Calendar"],
            ["bucket", `🪣 Bucket list${bucket.length ? ` (${bucket.filter((b) => b.data.done_at).length}/${bucket.length})` : ""}`],
            ["ideas", "💡 Ideas & picker"],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${tab === k ? "bg-ink text-white" : "bg-white/80 text-ink-soft hover:text-ink"}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === "calendar" && (
        <CalendarView
          events={events}
          now={now}
          onAdd={(day) => setEditor({ draft: draftFrom(undefined, day) })}
          onOpen={(e) => setEditor({ draft: draftFrom(e), id: e.id })}
          onDone={toggleDone}
          onCheck={toggleCheck}
          past={past}
          names={props.names}
        />
      )}
      {tab === "bucket" && <BucketList items={bucket} me={me} isOwner={isOwner} names={props.names} onAdd={addBucket} onToggle={toggleBucket} onDelete={deleteBucket} />}
      {tab === "ideas" && <IdeaPicker vibe={props.vibe} onPlan={planIdea} onBucket={(i) => addBucket(i.title, { emoji: i.emoji, idea_id: i.id }).then(() => flash("Added to your bucket list ✓"))} />}

      {editor && (
        <EventEditor
          initial={editor.draft}
          editing={Boolean(editor.id)}
          onClose={() => setEditor(null)}
          onSave={(d) => saveEvent(d, editor.id)}
          onDelete={editor.id && (events.find((e) => e.id === editor.id)?.created_by === me || isOwner) ? () => deleteEvent(editor.id!) : undefined}
        />
      )}
      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-[70] mx-auto max-w-sm rounded-2xl bg-ink px-4 py-3 text-center text-sm font-semibold text-white shadow-lift sm:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function CalendarView({
  events,
  now,
  past,
  names,
  onAdd,
  onOpen,
  onDone,
  onCheck,
}: {
  events: EventRow[];
  now: Date;
  past: EventRow[];
  names: Record<string, string>;
  onAdd: (day: Date) => void;
  onOpen: (e: EventRow) => void;
  onDone: (e: EventRow) => void;
  onCheck: (e: EventRow, i: number) => void;
}) {
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selected, setSelected] = useState(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const gridStart = new Date(month);
  gridStart.setDate(1 - ((month.getDay() + 6) % 7)); // Monday first
  const days = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  const gridEnd = new Date(days[41].getFullYear(), days[41].getMonth(), days[41].getDate() + 1);
  const byDay = new Map<string, { e: EventRow; at: Date }[]>();
  events.forEach((e) =>
    occurrencesIn(e, gridStart, gridEnd).forEach((at) => {
      const k = at.toDateString();
      byDay.set(k, [...(byDay.get(k) ?? []), { e, at }]);
    }),
  );
  const dayEvents = (byDay.get(selected.toDateString()) ?? []).sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <div className="paper-card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="grid h-9 w-9 place-items-center rounded-full bg-paper hover:bg-paper-deep" aria-label="Previous month">
            ‹
          </button>
          <h3 className="font-display text-xl font-semibold" data-testid="month-label">
            {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </h3>
          <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="grid h-9 w-9 place-items-center rounded-full bg-paper hover:bg-paper-deep" aria-label="Next month">
            ›
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wider text-ink-faint">
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {days.map((d) => {
            const list = byDay.get(d.toDateString()) ?? [];
            const inMonth = d.getMonth() === month.getMonth();
            const isSel = sameDay(d, selected);
            const isToday = sameDay(d, now);
            return (
              <button
                key={d.toISOString()}
                onClick={() => setSelected(d)}
                onDoubleClick={() => onAdd(d)}
                aria-label={`${d.toDateString()}${list.length ? `, ${list.length} plan${list.length > 1 ? "s" : ""}` : ""}`}
                aria-pressed={isSel}
                className={`relative flex aspect-square flex-col items-center justify-start rounded-xl pt-1.5 text-sm transition ${isSel ? "bg-rose text-white" : isToday ? "bg-rose-soft" : "hover:bg-paper"} ${inMonth ? "" : "opacity-35"}`}
              >
                <span className="font-semibold">{d.getDate()}</span>
                <span className="mt-0.5 flex gap-0.5">
                  {list.slice(0, 3).map(({ e }) => (
                    <span key={e.id} className="text-[10px] leading-none sm:text-xs">
                      {EVENT_KINDS[e.kind].emoji}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="space-y-4">
        <div className="rounded-[24px] bg-white/70 p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold">{selected.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>
            <button onClick={() => onAdd(selected)} className="btn btn-ghost px-3 py-1.5 text-sm">
              + Add
            </button>
          </div>
          <ul className="mt-3 space-y-3" data-testid="day-events">
            {dayEvents.map(({ e, at }) => (
              <li key={e.id} className="rounded-2xl bg-white p-3 shadow-paper">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: EVENT_KINDS[e.kind].color }}>
                    {EVENT_KINDS[e.kind].emoji}
                  </span>
                  <button onClick={() => onOpen(e)} className="min-w-0 flex-1 text-left">
                    <span className={`block font-bold ${e.done_at && !e.repeat_yearly ? "text-ink-faint line-through" : ""}`}>{e.title}</span>
                    <span className="block text-xs text-ink-soft">
                      {e.all_day ? "All day" : at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                      {e.plan.location && ` · ${e.plan.location}`} · added by {names[e.created_by] ?? "someone"}
                    </span>
                  </button>
                  {!e.repeat_yearly && (
                    <button onClick={() => onDone(e)} className={`rounded-full px-3 py-1 text-xs font-bold ${e.done_at ? "bg-sage/50 text-[#2f6b3f]" : "bg-paper text-ink-soft hover:bg-paper-deep"}`} aria-pressed={Boolean(e.done_at)}>
                      {e.done_at ? "✓ Done" : "Mark done"}
                    </button>
                  )}
                </div>
                {e.plan.checklist.length > 0 && (
                  <ul className="mt-2 space-y-1 pl-[52px]">
                    {e.plan.checklist.map((c, i) => (
                      <li key={i}>
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={c.done} onChange={() => onCheck(e, i)} className="h-4 w-4 accent-[var(--color-rose)]" />
                          <span className={c.done ? "text-ink-faint line-through" : ""}>{c.text}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
                {e.plan.notes && <p className="mt-2 whitespace-pre-wrap pl-[52px] text-sm text-ink-soft">{e.plan.notes}</p>}
                {e.plan.link && /^https?:\/\//.test(e.plan.link) && (
                  <a href={e.plan.link} target="_blank" rel="noreferrer" className="mt-1 block truncate pl-[52px] text-sm font-semibold text-rose-deep underline">
                    {e.plan.link}
                  </a>
                )}
              </li>
            ))}
            {!dayEvents.length && <li className="text-sm text-ink-faint">Nothing on this day. Tap + Add, or double-tap a day.</li>}
          </ul>
        </div>
        {past.length > 0 && (
          <details className="rounded-[24px] bg-white/60 p-5">
            <summary className="cursor-pointer font-display text-lg font-semibold">Past plans ({past.length})</summary>
            <ul className="mt-2 space-y-1.5 text-sm">
              {past.slice(0, 30).map((e) => (
                <li key={e.id} className="flex items-center gap-2">
                  <span>{e.done_at ? "✅" : EVENT_KINDS[e.kind].emoji}</span>
                  <button onClick={() => onOpen(e)} className="truncate text-left hover:underline">
                    {e.title}
                  </button>
                  <span className="ml-auto shrink-0 text-xs text-ink-faint">{new Date(e.starts_at).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}

function BucketList({
  items,
  me,
  isOwner,
  names,
  onAdd,
  onToggle,
  onDelete,
}: {
  items: BucketRow[];
  me: string;
  isOwner: boolean;
  names: Record<string, string>;
  onAdd: (text: string) => Promise<void>;
  onToggle: (b: BucketRow) => Promise<void>;
  onDelete: (b: BucketRow) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const open = items.filter((b) => !b.data.done_at).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const done = items.filter((b) => b.data.done_at).sort((a, b) => (b.data.done_at ?? "").localeCompare(a.data.done_at ?? ""));
  const pct = items.length ? Math.round((done.length / items.length) * 100) : 0;
  const row = (b: BucketRow) => (
    <li key={b.id} className="group flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-paper" data-testid="bucket-item">
      <button
        onClick={() => onToggle(b)}
        aria-label={b.data.done_at ? `Mark "${b.data.text}" not done` : `Mark "${b.data.text}" done`}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition ${b.data.done_at ? "border-sage bg-sage text-white" : "border-ink/20 hover:border-rose"}`}
      >
        {b.data.done_at && "✓"}
      </button>
      <span className="text-xl">{b.data.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className={`block ${b.data.done_at ? "text-ink-faint line-through" : "font-semibold"}`}>{b.data.text}</span>
        {b.data.done_at && (
          <span className="block text-xs text-ink-faint">
            done {new Date(b.data.done_at).toLocaleDateString()} {b.data.done_by && `· ticked by ${names[b.data.done_by] ?? "someone"}`}
          </span>
        )}
      </span>
      {(b.author_id === me || isOwner) && (
        <button onClick={() => onDelete(b)} className="text-sm text-ink-faint opacity-0 transition hover:text-rose-deep group-hover:opacity-100 focus:opacity-100" aria-label={`Delete "${b.data.text}"`}>
          ✕
        </button>
      )}
    </li>
  );
  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-3">
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            setBusy(true);
            await onAdd(text.trim());
            setText("");
            setBusy(false);
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value.slice(0, 160))} placeholder="See the northern lights together…" aria-label="New bucket list item" className="min-w-0 flex-1 rounded-full bg-white px-5 py-3 shadow-paper outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]" />
          <button disabled={!text.trim() || busy} className="btn btn-primary px-5 py-3">
            {busy ? <Spinner /> : "Add"}
          </button>
        </form>
        <ul className="space-y-2">{open.map(row)}</ul>
        {!items.length && <p className="rounded-2xl bg-white/60 p-6 text-center text-ink-soft">Your bucket list is empty. Add dreams big and small, or grab some from Ideas.</p>}
        {done.length > 0 && (
          <>
            <h4 className="pt-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-soft">Done together 🎉</h4>
            <ul className="space-y-2">{done.map(row)}</ul>
          </>
        )}
      </div>
      <div className="paper-card h-fit p-6 text-center">
        <p className="font-display text-5xl font-semibold text-rose" data-testid="bucket-progress">
          {pct}%
        </p>
        <p className="mt-1 text-ink-soft">
          {done.length} of {items.length} done
        </p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-paper">
          <div className="h-full rounded-full bg-rose transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

function IdeaPicker({ vibe, onPlan, onBucket }: { vibe: string; onPlan: (i: Idea) => void; onBucket: (i: Idea) => void }) {
  const [cat, setCat] = useState<Idea["category"] | "all">("all");
  const [remoteOnly, setRemoteOnly] = useState(vibe === "long_distance");
  const [freeOnly, setFreeOnly] = useState(false);
  const [picked, setPicked] = useState<Idea | null>(null);
  const [spinning, setSpinning] = useState<Idea | null>(null);
  const list = suggestFor(vibe).filter((i) => (cat === "all" || i.category === cat) && (!remoteOnly || i.remote) && (!freeOnly || i.cost === 0));

  function spin() {
    if (!list.length) return;
    setPicked(null);
    let n = 0;
    const total = 14 + Math.floor(Math.random() * 6);
    const tick = () => {
      const i = list[Math.floor(Math.random() * list.length)];
      setSpinning(i);
      n++;
      if (n < total) setTimeout(tick, 60 + n * 12);
      else {
        setSpinning(null);
        setPicked(i);
      }
    };
    tick();
  }

  const shown = spinning ?? picked;
  return (
    <div className="space-y-5">
      <div className="paper-card flex flex-col items-center p-6 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">Can&apos;t decide?</p>
        <div className={`mt-3 grid min-h-[120px] w-full max-w-md place-items-center rounded-3xl bg-paper p-5 ${spinning ? "animate-pulse" : ""}`} data-testid="picker-result">
          {shown ? (
            <div>
              <p className="text-5xl">{shown.emoji}</p>
              <p className="font-display mt-2 text-2xl font-semibold">{shown.title}</p>
            </div>
          ) : (
            <p className="text-ink-faint">Spin to get a random idea from the list below.</p>
          )}
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button onClick={spin} disabled={!list.length || Boolean(spinning)} className="btn btn-primary px-6 py-3">
            🎲 {picked ? "Spin again" : "Surprise us"}
          </button>
          {picked && (
            <>
              <button onClick={() => onPlan(picked)} className="btn btn-ghost px-5 py-3">
                🗓️ Plan it
              </button>
              <button onClick={() => onBucket(picked)} className="btn btn-ghost px-5 py-3">
                🪣 Bucket list
              </button>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "cozy", "food", "outdoors", "creative", "adventure", "games"] as const).map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`rounded-full px-3 py-1.5 text-sm font-semibold capitalize ${cat === c ? "bg-ink text-white" : "bg-white/80 text-ink-soft"}`}>
            {c}
          </button>
        ))}
        <label className="ml-2 flex items-center gap-1.5 text-sm font-semibold text-ink-soft">
          <input type="checkbox" checked={remoteOnly} onChange={(e) => setRemoteOnly(e.target.checked)} className="h-4 w-4 accent-[var(--color-rose)]" /> Works apart
        </label>
        <label className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft">
          <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} className="h-4 w-4 accent-[var(--color-rose)]" /> Free
        </label>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((i) => (
          <li key={i.id} className="flex flex-col rounded-2xl bg-white p-4 shadow-paper">
            <p className="text-3xl">{i.emoji}</p>
            <p className="mt-2 font-bold">{i.title}</p>
            <p className="text-xs text-ink-faint">
              {COST_LABEL[i.cost]} · {i.category}
              {i.remote && " · works apart"}
            </p>
            <div className="mt-3 flex gap-2">
              <button onClick={() => onPlan(i)} className="btn btn-ghost px-3 py-1.5 text-xs">
                Plan it
              </button>
              <button onClick={() => onBucket(i)} className="btn btn-ghost px-3 py-1.5 text-xs">
                + Bucket
              </button>
            </div>
          </li>
        ))}
        {!list.length && <li className="text-ink-soft">No ideas match those filters.</li>}
      </ul>
      <p className="text-xs text-ink-faint">{IDEAS.length} ideas in total. Suggestions are sorted for your kind of Space.</p>
    </div>
  );
}
