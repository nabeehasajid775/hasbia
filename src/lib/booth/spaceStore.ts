"use client";

import { createClient } from "@/lib/supabase/client";
import { uploadToSpace } from "@/lib/items/media";
import type { SavedStrip, StripStore } from "./store";

/** Where a strip saved from the booth lands: a Space instead of this device. */
export interface SpaceTarget {
  id: string;
  name: string;
  me: string;
}

const WALL_W = 1400;
const WALL_H = 1000;

/**
 * Saves strips into a Space: the image goes to private Storage under spaces/<id>/,
 * an `items` row of kind "strip" points at it, and a `media` row records the file.
 * With `pinToWall`, the strip also gets a spot on the Room wall.
 */
export function spaceStripStore(space: SpaceTarget, opts: { pinToWall: () => boolean }): StripStore {
  const supabase = createClient();
  return {
    async save(strip: SavedStrip) {
      const path = await uploadToSpace(supabase, space.id, strip.blob, "jpg");
      const w = 150;
      const h = Math.round((w * strip.height) / strip.width);
      const wall = opts.pinToWall()
        ? {
            x: Math.round(40 + Math.random() * (WALL_W - w - 80)),
            y: Math.round(30 + Math.random() * Math.max(10, WALL_H - h - 60)),
            rotation: Math.round((Math.random() * 10 - 5) * 10) / 10,
            z: Math.floor(Date.now() / 1000) % 1_000_000,
          }
        : null;
      const { data, error } = await supabase
        .from("items")
        .insert({
          space_id: space.id,
          author_id: space.me,
          kind: "strip",
          data: {
            path,
            width: strip.width,
            height: strip.height,
            caption: strip.caption.slice(0, 140),
            layout_id: strip.layoutId,
            frame_id: strip.frameId,
            filter_id: strip.filterId,
          },
          wall,
        })
        .select("id")
        .single();
      if (error || !data) {
        await supabase.storage.from("space-media").remove([path]);
        throw new Error(error?.message ?? "Could not save the strip");
      }
      await supabase.from("media").insert({
        space_id: space.id,
        owner_id: space.me,
        item_id: data.id,
        path,
        mime: "image/jpeg",
        width: strip.width,
        height: strip.height,
        bytes: strip.blob.size,
      });
    },
    async list() {
      throw new Error("Use the Space collection page to list strips.");
    },
    async remove() {
      throw new Error("Remove strips from the Space collection page.");
    },
  };
}
