import { z } from "zod";

export const EVENT_KINDS = {
  date_night: { label: "Date night", emoji: "🌙", color: "#c6b3f0" },
  hangout: { label: "Hangout", emoji: "🎉", color: "#ffb37a" },
  call: { label: "Call", emoji: "📞", color: "#9bc9a5" },
  trip: { label: "Trip", emoji: "✈️", color: "#8fc7e6" },
  birthday: { label: "Birthday", emoji: "🎂", color: "#ffd3dc" },
  anniversary: { label: "Anniversary", emoji: "💞", color: "#f25c78" },
  occasion: { label: "Occasion", emoji: "🎁", color: "#ffe08a" },
  other: { label: "Other", emoji: "📌", color: "#e6d6c8" },
} as const;
export type EventKind = keyof typeof EVENT_KINDS;
export const EVENT_KIND_KEYS = Object.keys(EVENT_KINDS) as EventKind[];

export const planData = z.object({
  location: z.string().max(200).default(""),
  notes: z.string().max(2000).default(""),
  link: z.string().max(500).default(""),
  checklist: z.array(z.object({ text: z.string().min(1).max(200), done: z.boolean().default(false) })).max(30).default([]),
  idea_id: z.string().max(60).optional(),
});
export type Plan = z.infer<typeof planData>;

export type EventRow = {
  id: string;
  space_id: string;
  created_by: string;
  title: string;
  kind: EventKind;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  repeat_yearly: boolean;
  plan: Plan;
  done_at: string | null;
  created_at: string;
};

export function parseEvent(r: Record<string, unknown>): EventRow {
  const kind = (EVENT_KIND_KEYS as string[]).includes(r.kind as string) ? (r.kind as EventKind) : "other";
  const plan = planData.safeParse(r.plan ?? {});
  return { ...(r as unknown as EventRow), kind, plan: plan.success ? plan.data : planData.parse({}) };
}

/** When this event next happens (yearly events roll forward to this or next year). */
export function nextOccurrence(e: Pick<EventRow, "starts_at" | "repeat_yearly" | "all_day">, now = new Date()): Date {
  const start = new Date(e.starts_at);
  if (!e.repeat_yearly) return start;
  const d = new Date(start);
  d.setFullYear(now.getFullYear());
  const endOfDay = new Date(d);
  if (e.all_day) endOfDay.setHours(23, 59, 59, 999);
  if ((e.all_day ? endOfDay : d) < now) d.setFullYear(now.getFullYear() + 1);
  return d;
}

/** Occurrences of an event that fall inside [from, to) — yearly events can appear in any year. */
export function occurrencesIn(e: EventRow, from: Date, to: Date): Date[] {
  const start = new Date(e.starts_at);
  if (!e.repeat_yearly) return start >= from && start < to ? [start] : [];
  const out: Date[] = [];
  for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
    const d = new Date(start);
    d.setFullYear(y);
    if (d >= from && d < to && d >= new Date(start.getFullYear(), start.getMonth(), start.getDate())) out.push(d);
  }
  return out;
}

export function isUpcoming(e: EventRow, now = new Date()) {
  if (e.done_at && !e.repeat_yearly) return false;
  const at = nextOccurrence(e, now);
  if (e.all_day) {
    const end = new Date(at);
    end.setHours(23, 59, 59, 999);
    return end >= now;
  }
  return (e.ends_at && !e.repeat_yearly ? new Date(e.ends_at) : at) >= now;
}

/** "2026-12-24T19:00" in the viewer's own time zone, for <input type="datetime-local">. */
export function toLocalInput(d: Date, dateOnly = false) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return dateOnly ? day : `${day}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
