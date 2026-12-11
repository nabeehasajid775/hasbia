import type { SupabaseClient } from "@supabase/supabase-js";
import {
  bucketData,
  capsuleData,
  capsuleEntryData,
  collectionData,
  doodleData,
  letterData,
  noteData,
  photoData,
  stripData,
  type BucketData,
  type CapsuleData,
  type CapsuleEntryData,
  type CollectionData,
  type LetterData,
} from "@/lib/items/schemas";
import { parseEvent, type EventRow } from "@/lib/plans/events";
import type { z } from "zod";

type Base = {
  id: string;
  author_id: string;
  created_at: string;
  happened_on: string; // YYYY-MM-DD
  pinned_at: string | null;
  unlock_at: string | null;
  audience: string[] | null;
  parent_id: string | null;
  on_wall: boolean;
};

export type MemItem = Base &
  (
    | { kind: "photo"; data: z.infer<typeof photoData> }
    | { kind: "strip"; data: z.infer<typeof stripData> }
    | { kind: "doodle"; data: z.infer<typeof doodleData> }
    | { kind: "note"; data: z.infer<typeof noteData> }
    | { kind: "letter"; data: LetterData }
    | { kind: "capsule"; data: CapsuleData }
    | { kind: "capsule_entry"; data: CapsuleEntryData }
    | { kind: "collection"; data: CollectionData }
    | { kind: "bucket"; data: BucketData }
  );
export type MemKind = MemItem["kind"];

export const MEM_KINDS: MemKind[] = ["photo", "strip", "doodle", "note", "letter", "capsule", "capsule_entry", "collection", "bucket"];
const PARSERS: Record<MemKind, z.ZodType> = {
  photo: photoData,
  strip: stripData,
  doodle: doodleData,
  note: noteData,
  letter: letterData,
  capsule: capsuleData,
  capsule_entry: capsuleEntryData,
  collection: collectionData,
  bucket: bucketData,
};

export const ITEM_COLUMNS = "id, author_id, kind, data, created_at, happened_on, pinned_at, unlock_at, audience, parent_id, wall";

export function parseMemRow(r: Record<string, unknown>): MemItem | null {
  const kind = r.kind as MemKind;
  if (!MEM_KINDS.includes(kind)) return null;
  const d = PARSERS[kind].safeParse(r.data);
  if (!d.success) return null;
  return {
    id: r.id as string,
    author_id: r.author_id as string,
    created_at: r.created_at as string,
    happened_on: (r.happened_on as string) ?? (r.created_at as string).slice(0, 10),
    pinned_at: (r.pinned_at as string | null) ?? null,
    unlock_at: (r.unlock_at as string | null) ?? null,
    audience: (r.audience as string[] | null) ?? null,
    parent_id: (r.parent_id as string | null) ?? null,
    on_wall: Boolean(r.wall),
    kind,
    data: d.data,
  } as MemItem;
}

export type Teaser = { id: string; kind: "letter" | "capsule" | "capsule_entry"; author_id: string; unlock_at: string; parent_id: string | null; created_at: string; title: string | null };
export type Reaction = { item_id: string; user_id: string; emoji: string };
export type Comment = { id: string; item_id: string; author_id: string; body: string; created_at: string };

export type MemoriesData = {
  items: MemItem[];
  events: EventRow[];
  teasers: Teaser[];
  reactions: Reaction[];
  comments: Comment[];
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadMemories(supabase: SupabaseClient<any>, spaceId: string): Promise<MemoriesData> {
  const [it, ev, te, re, co] = await Promise.all([
    supabase.from("items").select(ITEM_COLUMNS).eq("space_id", spaceId).in("kind", MEM_KINDS).order("created_at", { ascending: false }).limit(2000),
    supabase.from("events").select("*").eq("space_id", spaceId).order("starts_at").limit(1000),
    supabase.rpc("sealed_teasers", { sid: spaceId }),
    supabase.from("reactions").select("item_id, user_id, emoji").eq("space_id", spaceId).limit(5000),
    supabase.from("comments").select("id, item_id, author_id, body, created_at").eq("space_id", spaceId).order("created_at").limit(5000),
  ]);
  const err = it.error ?? ev.error ?? te.error ?? re.error ?? co.error;
  if (err) throw new Error(err.message);
  return {
    items: (it.data ?? []).map((r) => parseMemRow(r as Record<string, unknown>)).filter((x): x is MemItem => Boolean(x)),
    events: (ev.data ?? []).map((r) => parseEvent(r as Record<string, unknown>)),
    teasers: (te.data ?? []) as Teaser[],
    reactions: (re.data ?? []) as Reaction[],
    comments: (co.data ?? []) as Comment[],
  };
}

export const isOpen = (i: { unlock_at: string | null }, now = Date.now()) => !i.unlock_at || new Date(i.unlock_at).getTime() <= now;

/** Local YYYY-MM-DD for a date. */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Parse YYYY-MM-DD as a local date. */
export const fromYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
};

/** Short "in 2d 4h" style text for a future moment. */
export function untilText(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}
