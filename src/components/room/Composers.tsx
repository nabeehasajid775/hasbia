"use client";
/* eslint-disable @next/next/no-img-element -- canvas previews and local object URLs */

import { useEffect, useRef, useState } from "react";
import { STICKERS, stickerPreview } from "@/lib/booth/stickers";
import { NOTE_COLORS } from "@/lib/items/schemas";
import { Spinner } from "@/components/ui/form";
import { Modal } from "./Modal";

export function NoteComposer({
  initial,
  onSave,
  onClose,
}: {
  initial?: { text: string; color: string };
  onSave: (d: { text: string; color: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [text, setText] = useState(initial?.text ?? "");
  const [color, setColor] = useState(initial?.color ?? NOTE_COLORS[0]);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={initial ? "Edit note" : "Leave a note"} onClose={onClose}>
      <div className="mx-auto flex aspect-square max-w-[280px] p-5 shadow-lift" style={{ background: color, borderRadius: 4, rotate: "-1.5deg" }}>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 280))}
          placeholder="Write something sweet…"
          aria-label="Note text"
          className="font-display h-full w-full resize-none bg-transparent text-xl leading-snug text-ink outline-none placeholder:text-ink/40"
        />
      </div>
      <div className="mt-5 flex justify-center gap-2">
        {NOTE_COLORS.map((c) => (
          <button
            key={c}
            onClick={() => setColor(c)}
            aria-label={`Note colour ${c}`}
            className={`h-8 w-8 rounded-full shadow-paper ring-offset-2 ${color === c ? "ring-[3px] ring-rose" : ""}`}
            style={{ background: c }}
          />
        ))}
      </div>
      <p className="mt-2 text-center text-xs text-ink-faint">{280 - text.length} characters left</p>
      <button
        disabled={!text.trim() || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onSave({ text: text.trim(), color });
          } finally {
            setBusy(false);
          }
        }}
        className="btn btn-primary mt-4 w-full py-3"
      >
        {busy && <Spinner />} {initial ? "Save note" : "Stick it on the wall"}
      </button>
    </Modal>
  );
}

export function StickerPicker({ onPick, onClose }: { onPick: (id: string) => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- canvas previews only exist in the browser
    setPreviews(Object.fromEntries(STICKERS.map((s) => [s.id, stickerPreview(s, 120, true)])));
  }, []);
  return (
    <Modal title="Add a sticker" onClose={onClose}>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {STICKERS.map((s) => (
          <button
            key={s.id}
            disabled={Boolean(busy)}
            onClick={async () => {
              setBusy(s.id);
              try {
                await onPick(s.id);
              } finally {
                setBusy(null);
              }
            }}
            aria-label={`Sticker ${s.id}`}
            className="grid aspect-square place-items-center rounded-2xl bg-paper p-2 transition hover:scale-105 hover:bg-paper-deep"
          >
            {busy === s.id ? <Spinner /> : previews[s.id] ? <img src={previews[s.id]} alt="" className="max-h-full max-w-full" /> : null}
          </button>
        ))}
      </div>
    </Modal>
  );
}

const PENS = ["#2b1b17", "#f25c78", "#ff8a5b", "#f5b83d", "#5fae7a", "#4fa3c7", "#8b6fd6", "#ffffff"];

export function DoodlePad({ onSave, onClose }: { onSave: (png: Blob) => Promise<void>; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [pen, setPen] = useState(PENS[1]);
  const [width, setWidth] = useState(8);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const history = useRef<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fffdf8";
    g.fillRect(0, 0, c.width, c.height);
  }, []);

  function pos(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * ref.current!.width, y: ((e.clientY - r.top) / r.height) * ref.current!.height };
  }
  function down(e: React.PointerEvent) {
    const c = ref.current!;
    c.setPointerCapture(e.pointerId);
    history.current.push(c.getContext("2d")!.getImageData(0, 0, c.width, c.height));
    if (history.current.length > 30) history.current.shift();
    last.current = pos(e);
    move(e);
  }
  function move(e: React.PointerEvent) {
    if (!last.current) return;
    const g = ref.current!.getContext("2d")!;
    const p = pos(e);
    g.strokeStyle = pen;
    g.lineWidth = width;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(last.current.x, last.current.y);
    g.lineTo(p.x + 0.01, p.y);
    g.stroke();
    last.current = p;
    if (!dirty) setDirty(true);
  }
  function up() {
    last.current = null;
  }
  function undo() {
    const prev = history.current.pop();
    if (prev) ref.current!.getContext("2d")!.putImageData(prev, 0, 0);
    if (!history.current.length) setDirty(false);
  }

  return (
    <Modal title="Doodle something" onClose={onClose} wide>
      <canvas
        ref={ref}
        width={800}
        height={600}
        data-testid="doodle-canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="w-full touch-none rounded-2xl shadow-[inset_0_0_0_1.5px_rgba(43,27,23,0.1)]"
        style={{ aspectRatio: "4 / 3", cursor: "crosshair" }}
      />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {PENS.map((c) => (
          <button
            key={c}
            onClick={() => setPen(c)}
            aria-label={`Pen ${c}`}
            className={`h-8 w-8 rounded-full shadow-[inset_0_0_0_1.5px_rgba(43,27,23,0.15)] ring-offset-2 ${pen === c ? "ring-[3px] ring-rose" : ""}`}
            style={{ background: c }}
          />
        ))}
        <input type="range" min={3} max={28} value={width} onChange={(e) => setWidth(Number(e.target.value))} aria-label="Pen size" className="mx-2 w-28 accent-[var(--color-rose)]" />
        <button onClick={undo} className="btn btn-ghost px-3 py-1.5 text-sm" disabled={!dirty}>
          ↩ Undo
        </button>
      </div>
      <button
        disabled={!dirty || busy}
        onClick={async () => {
          setBusy(true);
          try {
            const blob = await new Promise<Blob>((res, rej) => ref.current!.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/png"));
            await onSave(blob);
          } finally {
            setBusy(false);
          }
        }}
        className="btn btn-primary mt-4 w-full py-3"
      >
        {busy && <Spinner />} Pin it to the wall
      </button>
    </Modal>
  );
}

export function PhotoComposer({
  file,
  onSave,
  onClose,
}: {
  file: File;
  onSave: (caption: string) => Promise<void>;
  onClose: () => void;
}) {
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URL lifecycle
    setSrc(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <Modal title="Add a photo" onClose={onClose}>
      <div className="mx-auto max-w-[300px] rotate-[-1.5deg] bg-white p-3 pb-2 shadow-lift">
        { }
        {src && <img src={src} alt="" className="max-h-[50dvh] w-full object-cover" />}
        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value.slice(0, 140))}
          placeholder="Add a caption…"
          aria-label="Caption"
          className="font-display mt-2 w-full bg-transparent text-center text-lg outline-none placeholder:text-ink-faint"
        />
      </div>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onSave(caption.trim());
          } finally {
            setBusy(false);
          }
        }}
        className="btn btn-primary mt-5 w-full py-3"
      >
        {busy && <Spinner />} {busy ? "Uploading…" : "Pin it to the wall"}
      </button>
    </Modal>
  );
}
