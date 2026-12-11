"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

/** A stroke with coordinates normalised to 0..1, so every screen size draws the same picture. */
export type Stroke = { c: string; s: number; p: number[] };
export const PEN_COLORS = ["#2b201a", "#f25c78", "#ff9f43", "#ffd23f", "#4caf6a", "#4a90d9", "#8e6cd8", "#ffffff"];
const SIZES = [3, 7, 14];

export type DrawPadHandle = { toCanvas: () => HTMLCanvasElement };

function paint(ctx: CanvasRenderingContext2D, w: number, h: number, strokes: Stroke[], bg: string) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const st of strokes) {
    ctx.strokeStyle = st.c;
    ctx.lineWidth = st.s * (w / 600);
    ctx.beginPath();
    for (let i = 0; i < st.p.length; i += 2) {
      const x = st.p[i] * w;
      const y = st.p[i + 1] * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    if (st.p.length === 2) ctx.lineTo(st.p[0] * w + 0.1, st.p[1] * h + 0.1);
    ctx.stroke();
  }
}

export const DrawPad = forwardRef<
  DrawPadHandle,
  {
    strokes: Stroke[];
    width: number;
    height: number;
    readOnly?: boolean;
    bg?: string;
    /** Called with a growing stroke while drawing (live), then once more when the stroke ends. */
    onStroke?: (s: Stroke, done: boolean) => void;
    onClear?: () => void;
    onUndo?: () => void;
    testId?: string;
  }
>(function DrawPad({ strokes, width, height, readOnly, bg = "#fffdf8", onStroke, onClear, onUndo, testId }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Stroke | null>(null);
  const lastSent = useRef(0);
  const [color, setColor] = useState(PEN_COLORS[0]);
  const [size, setSize] = useState(SIZES[1]);

  useImperativeHandle(ref, () => ({ toCanvas: () => canvas.current! }), []);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    paint(ctx, c.width, c.height, live.current ? [...strokes, live.current] : strokes, bg);
  }, [strokes, bg]);

  function point(e: React.PointerEvent) {
    const r = canvas.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  }
  function redraw() {
    const c = canvas.current!;
    paint(c.getContext("2d")!, c.width, c.height, live.current ? [...strokes, live.current] : strokes, bg);
  }

  return (
    <div className="w-full">
      <canvas
        ref={canvas}
        width={width}
        height={height}
        data-testid={testId}
        className={`w-full touch-none rounded-2xl shadow-paper ${readOnly ? "" : "cursor-crosshair"}`}
        style={{ aspectRatio: `${width} / ${height}` }}
        onPointerDown={(e) => {
          if (readOnly) return;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          live.current = { c: color, s: size, p: point(e) };
          redraw();
        }}
        onPointerMove={(e) => {
          if (!live.current) return;
          live.current = { ...live.current, p: [...live.current.p, ...point(e)] };
          redraw();
          if (Date.now() - lastSent.current > 80) {
            lastSent.current = Date.now();
            onStroke?.(live.current, false);
          }
        }}
        onPointerUp={() => {
          if (!live.current) return;
          const s = { ...live.current, p: live.current.p.map((v) => Math.round(v * 1000) / 1000) };
          live.current = null;
          onStroke?.(s, true);
        }}
        onLostPointerCapture={() => {
          if (!live.current) return;
          const s = live.current;
          live.current = null;
          onStroke?.(s, true);
        }}
      />
      {!readOnly && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {PEN_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Pen ${c}`} aria-pressed={color === c} className={`h-8 w-8 rounded-full border border-ink/15 ${color === c ? "ring-2 ring-ink ring-offset-2" : ""}`} style={{ background: c }} />
          ))}
          <span className="mx-1 h-6 w-px bg-ink/10" />
          {SIZES.map((s) => (
            <button key={s} type="button" onClick={() => setSize(s)} aria-label={`Size ${s}`} aria-pressed={size === s} className={`grid h-8 w-8 place-items-center rounded-full ${size === s ? "bg-ink/10" : ""}`}>
              <span className="rounded-full bg-ink" style={{ width: s + 2, height: s + 2 }} />
            </button>
          ))}
          {onUndo && (
            <button type="button" onClick={onUndo} className="btn btn-ghost ml-auto px-3 py-1.5 text-sm">
              ↩ Undo
            </button>
          )}
          {onClear && (
            <button type="button" onClick={onClear} className={`btn btn-ghost px-3 py-1.5 text-sm ${onUndo ? "" : "ml-auto"}`}>
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
});
