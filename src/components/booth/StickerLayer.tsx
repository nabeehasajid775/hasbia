"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { getSticker, stickerPreview, type PlacedSticker } from "@/lib/booth/stickers";

interface Props {
  stickers: PlacedSticker[];
  selected: string | null;
  onSelect: (uid: string | null) => void;
  onChange: (uid: string, patch: Partial<PlacedSticker>) => void;
  onRemove: (uid: string) => void;
  /** Strip width / height. */
  aspect: number;
}

type Gesture =
  | { kind: "move"; uid: string; startX: number; startY: number; origX: number; origY: number }
  | {
      kind: "transform";
      uid: string;
      cx: number;
      cy: number;
      startDist: number;
      startAngle: number;
      origSize: number;
      origRot: number;
    };

/**
 * Draggable stickers on top of the strip preview. Drag a sticker to move it;
 * drag its round handle to resize and rotate. Positions are stored as
 * fractions of the strip so the export can redraw them at full resolution.
 */
export function StickerLayer({ stickers, selected, onSelect, onChange, onRemove, aspect }: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [boxW, setBoxW] = useState(0);
  const gesture = useRef<Gesture | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setBoxW(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selected) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        onRemove(selected);
      } else if (e.key === "Escape") {
        onSelect(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, onRemove, onSelect]);

  const boxH = boxW / aspect;

  const startMove = (e: ReactPointerEvent, s: PlacedSticker) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect(s.uid);
    gesture.current = { kind: "move", uid: s.uid, startX: e.clientX, startY: e.clientY, origX: s.x, origY: s.y };
  };

  const startTransform = (e: ReactPointerEvent, s: PlacedSticker) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = boxRef.current!.getBoundingClientRect();
    const cx = rect.left + s.x * rect.width;
    const cy = rect.top + s.y * rect.height;
    gesture.current = {
      kind: "transform",
      uid: s.uid,
      cx,
      cy,
      startDist: Math.hypot(e.clientX - cx, e.clientY - cy),
      startAngle: Math.atan2(e.clientY - cy, e.clientX - cx),
      origSize: s.size,
      origRot: s.rotation,
    };
  };

  const onMove = (e: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g || !boxW) return;
    if (g.kind === "move") {
      const x = clamp(g.origX + (e.clientX - g.startX) / boxW, 0, 1);
      const y = clamp(g.origY + (e.clientY - g.startY) / boxH, 0, 1);
      onChange(g.uid, { x, y });
    } else {
      const dist = Math.hypot(e.clientX - g.cx, e.clientY - g.cy);
      const angle = Math.atan2(e.clientY - g.cy, e.clientX - g.cx);
      const size = clamp((g.origSize * dist) / Math.max(g.startDist, 1), 0.06, 0.9);
      const rotation = g.origRot + ((angle - g.startAngle) * 180) / Math.PI;
      onChange(g.uid, { size, rotation });
    }
  };

  const endGesture = () => {
    gesture.current = null;
  };

  return (
    <div
      ref={boxRef}
      className="absolute inset-0 touch-none select-none"
      onPointerDown={() => onSelect(null)}
      onPointerMove={onMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
    >
      {boxW > 0 &&
        stickers.map((s) => {
          const def = getSticker(s.stickerId);
          if (!def) return null;
          const h = s.size * boxW;
          const w = def.kind === "label" ? h * 2 : h;
          const isSel = s.uid === selected;
          return (
            <div
              key={s.uid}
              className="absolute"
              style={{
                left: s.x * boxW,
                top: s.y * boxH,
                width: w,
                height: h,
                transform: `translate(-50%, -50%) rotate(${s.rotation}deg)`,
                zIndex: isSel ? 20 : 10,
              }}
            >
              <div
                role="button"
                aria-label="Sticker: drag to move"
                tabIndex={0}
                onFocus={() => onSelect(s.uid)}
                onPointerDown={(e) => startMove(e, s)}
                onPointerMove={onMove}
                onPointerUp={endGesture}
                className={`h-full w-full cursor-grab rounded-xl active:cursor-grabbing ${
                  isSel ? "outline-2 outline-dashed outline-offset-2 outline-rose" : ""
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={stickerPreview(def)} alt="" draggable={false} className="pointer-events-none h-full w-full" />
              </div>
              {isSel && (
                <>
                  <button
                    aria-label="Remove sticker"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => onRemove(s.uid)}
                    className="absolute -left-3 -top-3 grid h-7 w-7 place-items-center rounded-full bg-ink text-sm font-bold text-white shadow-md"
                  >
                    ×
                  </button>
                  <div
                    role="slider"
                    aria-label="Resize and rotate sticker"
                    aria-valuenow={Math.round(s.size * 100)}
                    tabIndex={-1}
                    onPointerDown={(e) => startTransform(e, s)}
                    onPointerMove={onMove}
                    onPointerUp={endGesture}
                    className="absolute -bottom-3 -right-3 grid h-7 w-7 cursor-nwse-resize place-items-center rounded-full bg-rose text-white shadow-md"
                  >
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5V5h2.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </>
              )}
            </div>
          );
        })}
    </div>
  );
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}
