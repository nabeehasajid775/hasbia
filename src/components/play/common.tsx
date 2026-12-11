"use client";

import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import type { GameConn } from "@/lib/games/client";

export type Person = { user_id: string; name: string; color: string; avatar_url: string | null };

export type ViewProps<S> = {
  conn: GameConn;
  state: S;
  me: string;
  people: Map<string, Person>;
  now: number;
  flash: (msg: string) => void;
  /** Players (in seat order) who are in this game. */
  playing: boolean;
};

export const nameOf = (people: Map<string, Person>, id: string, me?: string) => (id === me ? "You" : people.get(id)?.name ?? "Someone");

export function Face({ people, id, size = 28 }: { people: Map<string, Person>; id: string; size?: number }) {
  const p = people.get(id);
  return <Avatar person={{ display_name: p?.name ?? "?", color: p?.color ?? "#e6d6c8", avatar_url: p?.avatar_url ?? null }} size={size} ring={false} />;
}

export function Scores({ people, scores, me, label = "pts", highlight }: { people: Map<string, Person>; scores: Record<string, number>; me: string; label?: string; highlight?: string[] }) {
  const rows = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return (
    <ul className="space-y-1.5" data-testid="scores">
      {rows.map(([id, s], i) => (
        <li key={id} className={`flex items-center gap-2 rounded-2xl px-3 py-2 ${highlight?.includes(id) ? "bg-rose-soft" : "bg-white"} shadow-paper`}>
          <span className="w-5 text-center text-sm font-bold text-ink-faint">{i + 1}</span>
          <Face people={people} id={id} size={26} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{nameOf(people, id, me)}</span>
          <span className="font-display text-lg font-semibold tabular-nums">{s}</span>
          <span className="text-xs text-ink-faint">{label}</span>
        </li>
      ))}
    </ul>
  );
}

export function Timer({ deadline, now, total }: { deadline: number; now: number; total: number }) {
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  const pct = Math.max(0, Math.min(100, ((deadline - now) / (total * 1000)) * 100));
  return (
    <div className="flex items-center gap-2" data-testid="timer">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-paper">
        <div className={`h-full rounded-full transition-[width] duration-300 ${left <= 5 ? "bg-rose-deep" : "bg-rose"}`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`w-10 text-right font-display text-lg font-semibold tabular-nums ${left <= 5 ? "text-rose-deep" : ""}`}>{left}s</span>
    </div>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[24px] bg-white p-5 shadow-paper ${className}`}>{children}</div>;
}

export function Waiting({ people, ids, done, me, verb = "answered" }: { people: Map<string, Person>; ids: string[]; done: string[]; me: string; verb?: string }) {
  return (
    <div className="flex flex-wrap gap-2" data-testid="waiting">
      {ids.map((id) => (
        <span key={id} className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${done.includes(id) ? "bg-sage/40 text-[#2f6b3f]" : "bg-paper text-ink-faint"}`}>
          <Face people={people} id={id} size={18} /> {nameOf(people, id, me)} {done.includes(id) ? `✓ ${verb}` : "…"}
        </span>
      ))}
    </div>
  );
}
