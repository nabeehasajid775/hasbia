"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

/** Shrink an image file in the browser to at most `max` px on the long side, as JPEG. */
export async function compressImage(file: Blob, max = 1600, quality = 0.85) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that image"))), "image/jpeg", quality),
  );
  return { blob, width, height };
}

/** Upload a file under spaces/<space_id>/ in the private bucket. Returns its path. */
export async function uploadToSpace(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  spaceId: string,
  blob: Blob,
  ext: "jpg" | "png",
) {
  const path = `spaces/${spaceId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("space-media")
    .upload(path, blob, { contentType: ext === "jpg" ? "image/jpeg" : "image/png" });
  if (error) throw new Error(error.message);
  return path;
}
