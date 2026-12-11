"use client";
/* eslint-disable @next/next/no-img-element -- signed private-storage URLs */

import { memo, useEffect, useState } from "react";
import { getSticker, stickerPreview } from "@/lib/booth/stickers";
import type { WallRow } from "@/lib/items/schemas";
import { cardSize } from "./types";

const stickerCache = new Map<string, string>();
function stickerSrc(id: string) {
  if (!stickerCache.has(id)) {
    const def = getSticker(id);
    stickerCache.set(id, def ? stickerPreview(def, 240, true) : "");
  }
  return stickerCache.get(id)!;
}

export const WallCard = memo(function WallCard({
  item,
  url,
  reactions,
  comments,
}: {
  item: WallRow;
  url?: string;
  reactions: { emoji: string; count: number; mine: boolean }[];
  comments: number;
}) {
  const { w, h } = cardSize(item.kind, item.data as never);
  const badges =
    reactions.length || comments ? (
      <span className="pointer-events-none absolute -bottom-3 left-2 flex gap-1">
        {reactions.slice(0, 3).map((r) => (
          <span key={r.emoji} className={`rounded-full px-1.5 py-0.5 text-xs font-bold shadow-paper ${r.mine ? "bg-rose-soft" : "bg-white"}`}>
            {r.emoji}
            {r.count > 1 && <span className="ml-0.5">{r.count}</span>}
          </span>
        ))}
        {comments > 0 && <span className="rounded-full bg-white px-1.5 py-0.5 text-xs font-bold shadow-paper">💬 {comments}</span>}
      </span>
    ) : null;
  const pin = item.pinned_at ? (
    <span className="pointer-events-none absolute -top-3 left-1/2 z-10 -translate-x-1/2 text-2xl drop-shadow" aria-label="Pinned">
      📌
    </span>
  ) : null;

  switch (item.kind) {
    case "note":
      return (
        <div
          className="relative flex flex-col p-4 shadow-lift"
          style={{ width: w, height: h, background: item.data.color, borderRadius: 4 }}
        >
          {pin}
          <span className="tape -top-3 left-1/2 w-16 -translate-x-1/2 rotate-[-3deg]" aria-hidden="true" />
          <p className="font-display line-clamp-[7] whitespace-pre-wrap break-words text-[17px] leading-snug text-ink">{item.data.text}</p>
          {badges}
        </div>
      );
    case "sticker":
      return (
        <div className="relative" style={{ width: w, height: h }}>
          {pin}
          <StickerImg id={item.data.sticker_id} />
          {badges}
        </div>
      );
    case "doodle":
      return (
        <div className="relative rounded-xl bg-white p-2 shadow-lift" style={{ width: w + 16 }}>
          {pin}
          <div style={{ width: w, height: h }} className="overflow-hidden rounded-lg bg-[#fffdf8]">
            {url ? <img src={url} alt="A doodle" draggable={false} className="h-full w-full select-none" /> : <Loading />}
          </div>
          {badges}
        </div>
      );
    case "strip":
      return (
        <div className="relative shadow-lift" style={{ width: w, height: h }}>
          {pin}
          <span className="tape -top-3 left-1/2 w-14 -translate-x-1/2 rotate-[4deg]" aria-hidden="true" />
          {url ? <img src={url} alt={item.data.caption || "Photo strip"} draggable={false} className="h-full w-full select-none" /> : <Loading />}
          {badges}
        </div>
      );
    default: {
      const d = item.data as { caption: string };
      return (
        <div className="relative bg-white p-3 pb-0 shadow-lift" style={{ width: w, height: h, borderRadius: 3 }}>
          {pin}
          <span className="tape -top-3 left-1/2 w-16 -translate-x-1/2 rotate-[2deg]" aria-hidden="true" />
          <div className="overflow-hidden bg-paper-deep" style={{ height: h - 56 }}>
            {url ? <img src={url} alt={d.caption || "Photo"} draggable={false} className="h-full w-full select-none object-cover" /> : <Loading />}
          </div>
          <p className="font-display truncate pt-2 text-center text-[15px] text-ink">{d.caption}</p>
          {badges}
        </div>
      );
    }
  }
});

function Loading() {
  return <div className="h-full w-full animate-pulse bg-paper-deep" />;
}

/** Stickers are drawn on a canvas, which only exists in the browser, so render them after mount. */
function StickerImg({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(() => (typeof document === "undefined" ? null : (stickerCache.get(id) ?? null)));
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- canvas drawing is browser-only
    setSrc(stickerSrc(id));
  }, [id]);
  return src ? (
    <img src={src} alt="" draggable={false} className="h-full w-full select-none object-contain drop-shadow-md" />
  ) : (
    <div className="h-full w-full" />
  );
}
