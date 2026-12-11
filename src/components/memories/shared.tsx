"use client";
/* eslint-disable @next/next/no-img-element */

import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import type { RoomMember } from "@/components/room/types";
import type { CapsuleEntryData, LetterData } from "@/lib/items/schemas";
import type { MemItem } from "@/lib/memories/model";

export type Ctx = {
  me: string;
  isOwner: boolean;
  members: Map<string, RoomMember>;
  urls: Record<string, string>;
  now: number;
};

export const nameOf = (ctx: Ctx, id: string) => (id === ctx.me ? "You" : ctx.members.get(id)?.name ?? "Someone who left");

export function Who({ ctx, id, size = 24 }: { ctx: Ctx; id: string; size?: number }) {
  const m = ctx.members.get(id);
  if (!m) return <span className="inline-block rounded-full bg-paper-deep" style={{ width: size, height: size }} />;
  return <Avatar person={{ display_name: m.name, color: m.color, avatar_url: m.avatar_url }} size={size} ring={false} />;
}

export const fmtDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined });
export const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function LetterPaper({ data, from, to, children }: { data: LetterData; from: string; to: string; children?: ReactNode }) {
  return (
    <div className="relative rounded-[18px] px-6 py-6 shadow-paper sm:px-8" style={{ background: data.paper, backgroundImage: "repeating-linear-gradient(transparent 0 31px, rgba(43,32,26,0.07) 31px 32px)" }} data-testid="letter-paper">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">
        To {to} · from {from}
      </p>
      {data.title && <h3 className="font-display mt-2 text-2xl font-semibold">{data.title}</h3>}
      <p className="font-display mt-3 whitespace-pre-wrap text-lg leading-8">{data.body}</p>
      {children}
    </div>
  );
}

export function EntryView({ data, url }: { data: CapsuleEntryData; url?: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 shadow-paper">
      {data.path && (url ? <img src={url} alt={data.text || "Capsule photo"} className="mb-2 w-full rounded-xl" /> : <div className="mb-2 aspect-[4/3] animate-pulse rounded-xl bg-paper" />)}
      {data.text && <p className="whitespace-pre-wrap text-sm">{data.text}</p>}
    </div>
  );
}

/** Small square preview for a memory item. */
export function Thumb({ item, url, className = "" }: { item: MemItem; url?: string; className?: string }) {
  if (item.kind === "photo" || item.kind === "strip" || item.kind === "doodle" || (item.kind === "capsule_entry" && item.data.path)) {
    return url ? (
      <img src={url} alt={"caption" in item.data ? item.data.caption : ""} className={`h-full w-full object-cover ${item.kind === "doodle" ? "bg-[#fffdf8] object-contain" : ""} ${className}`} />
    ) : (
      <div className={`h-full w-full animate-pulse bg-paper ${className}`} />
    );
  }
  if (item.kind === "note") {
    return (
      <div className={`flex h-full w-full items-center justify-center p-2 text-center text-xs font-semibold ${className}`} style={{ background: item.data.color }}>
        <span className="line-clamp-4">{item.data.text}</span>
      </div>
    );
  }
  const emoji = item.kind === "letter" ? "💌" : item.kind === "capsule" ? "⏳" : item.kind === "bucket" ? item.data.emoji : "✨";
  return <div className={`grid h-full w-full place-items-center bg-paper text-3xl ${className}`}>{emoji}</div>;
}

export function EmptyState({ emoji, title, body, children }: { emoji: string; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="rounded-[24px] bg-white/60 p-8 text-center">
      <p className="text-4xl">{emoji}</p>
      <p className="font-display mt-2 text-xl font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-ink-soft">{body}</p>
      {children}
    </div>
  );
}
