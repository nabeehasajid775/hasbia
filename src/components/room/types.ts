export type RoomMember = {
  user_id: string;
  name: string;
  color: string;
  avatar_url: string | null;
  role: "owner" | "member";
};
export type Reaction = { item_id: string; user_id: string; emoji: string };
export type Comment = { id: string; item_id: string; author_id: string; body: string; created_at: string };

export const WALL_W = 1400;
export const WALL_H = 1000;

/** Logical size of a wall card, used for placement and hit areas. */
export function cardSize(kind: string, data: { width?: number; height?: number; size?: number }) {
  switch (kind) {
    case "note":
      return { w: 200, h: 200 };
    case "sticker":
      return { w: data.size ?? 96, h: data.size ?? 96 };
    case "doodle": {
      const w = 240;
      return { w, h: Math.round((w * (data.height ?? 1)) / (data.width ?? 1)) };
    }
    case "strip": {
      const w = 150;
      return { w, h: Math.round((w * (data.height ?? 3)) / (data.width ?? 1)) };
    }
    default: {
      // photo, polaroid: 12px border, 44px bottom
      const w = 230;
      return { w, h: Math.round(((w - 24) * (data.height ?? 3)) / (data.width ?? 4)) + 56 };
    }
  }
}
