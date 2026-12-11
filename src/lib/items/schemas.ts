import { z } from "zod";

/**
 * Shapes of `items.data` per kind. The database stores jsonb; the app validates
 * on the way in and out so one bad row can't break a page.
 */
export const NOTE_COLORS = ["#ffe08a", "#ffd3dc", "#cfe6d3", "#e2d7fa", "#ffd2b0", "#ffffff"] as const;

export const noteData = z.object({
  text: z.string().trim().min(1).max(280),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#ffe08a"),
});
export const photoData = z.object({
  path: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  caption: z.string().max(140).default(""),
});
export const doodleData = z.object({
  path: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export const stickerData = z.object({
  sticker_id: z.string().min(1).max(40),
  size: z.number().min(40).max(200).default(96),
});
export const stripData = z.object({
  path: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  caption: z.string().max(140).default(""),
});

export const wallPos = z.object({
  x: z.number(),
  y: z.number(),
  rotation: z.number().default(0),
  z: z.number().int().default(0),
});
export type WallPos = z.infer<typeof wallPos>;

export const WALL_KINDS = ["note", "photo", "doodle", "sticker", "strip"] as const;
export type WallKind = (typeof WALL_KINDS)[number];

export type WallItem =
  | { kind: "note"; data: z.infer<typeof noteData> }
  | { kind: "photo"; data: z.infer<typeof photoData> }
  | { kind: "doodle"; data: z.infer<typeof doodleData> }
  | { kind: "sticker"; data: z.infer<typeof stickerData> }
  | { kind: "strip"; data: z.infer<typeof stripData> };

export type WallRow = WallItem & {
  id: string;
  space_id: string;
  author_id: string;
  wall: WallPos;
  pinned_at: string | null;
  created_at: string;
};

const parsers = { note: noteData, photo: photoData, doodle: doodleData, sticker: stickerData, strip: stripData };

/** Turn a raw items row into a typed wall row, or null if it isn't a valid wall item. */
export function parseWallRow(r: {
  id: string;
  space_id: string;
  author_id: string;
  kind: string;
  data: unknown;
  wall: unknown;
  pinned_at: string | null;
  created_at: string;
}): WallRow | null {
  if (!(WALL_KINDS as readonly string[]).includes(r.kind)) return null;
  const data = parsers[r.kind as WallKind].safeParse(r.data);
  const wall = wallPos.safeParse(r.wall);
  if (!data.success || !wall.success) return null;
  return {
    id: r.id,
    space_id: r.space_id,
    author_id: r.author_id,
    kind: r.kind,
    data: data.data,
    wall: wall.data,
    pinned_at: r.pinned_at,
    created_at: r.created_at,
  } as WallRow;
}

export const REACTIONS = ["❤️", "😂", "🥹", "😍", "🔥", "👏"] as const;

export const bucketData = z.object({
  text: z.string().trim().min(1).max(160),
  emoji: z.string().max(8).default("✨"),
  done_at: z.string().nullable().default(null),
  done_by: z.string().nullable().default(null),
  idea_id: z.string().max(60).optional(),
});
export type BucketData = z.infer<typeof bucketData>;

// ---------- Memories ----------
export const LETTER_PAPERS = ["#fff8ec", "#ffe9ef", "#eaf5ec", "#efe9fb", "#fff3c9"] as const;
export const letterData = z.object({
  title: z.string().trim().max(80).default(""),
  body: z.string().trim().min(1).max(5000),
  paper: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#fff8ec"),
  occasion: z.string().max(80).optional(),
});
export type LetterData = z.infer<typeof letterData>;

export const capsuleData = z.object({
  title: z.string().trim().min(1).max(80),
  note: z.string().max(500).default(""),
});
export type CapsuleData = z.infer<typeof capsuleData>;

export const capsuleEntryData = z
  .object({
    text: z.string().trim().max(1000).default(""),
    path: z.string().min(1).optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })
  .refine((d) => d.text.length > 0 || d.path, "Write something or add a photo");
export type CapsuleEntryData = z.infer<typeof capsuleEntryData>;

export const collectionData = z.object({
  title: z.string().trim().min(1).max(60),
  emoji: z.string().max(8).default("📁"),
  item_ids: z.array(z.string().uuid()).max(300).default([]),
});
export type CollectionData = z.infer<typeof collectionData>;
