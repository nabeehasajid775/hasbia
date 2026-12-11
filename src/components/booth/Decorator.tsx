"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { canvasToBlob, composeStrip } from "@/lib/booth/compose";
import { loadDisplayFont } from "@/lib/booth/fonts";
import { FRAMES, getFrame } from "@/lib/booth/frames";
import { layoutGeometry, type BoothLayout } from "@/lib/booth/layouts";
import { STICKERS, stickerPreview, type PlacedSticker } from "@/lib/booth/stickers";
import { localStripStore, newId, type StripStore } from "@/lib/booth/store";
import { usePref } from "./prefs";
import { StickerLayer } from "./StickerLayer";

interface Props {
  layout: BoothLayout;
  filterId: string;
  shots: HTMLCanvasElement[];
  onRetake: () => void;
  /** Where "Save" puts the strip. Defaults to this device; a Space will pass its own store. */
  store?: StripStore;
  /** Wording and links for where strips are saved (defaults: this device). */
  target?: { saveLabel: string; savedLabel: string; collectionHref: string; collectionLabel: string; extra?: React.ReactNode };
}

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

const PREVIEW_SCALE = 0.6;

const LOCAL_TARGET = {
  saveLabel: "Save to my strips",
  savedLabel: "Saved to your strips ✿",
  collectionHref: "/booth/collection",
  collectionLabel: "See my strips",
};

export function Decorator({ layout, filterId, shots, onRetake, store = localStripStore, target = LOCAL_TARGET }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [frameId, setFrameId] = usePref("frame", FRAMES[0].id);
  const [caption, setCaption] = usePref("caption", "");
  const [showDate, setShowDate] = usePref("showDate", true);
  const [font, setFont] = useState<string | null>(null);
  const [stickers, setStickers] = useState<PlacedSticker[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [canShare] = useState(() => typeof navigator !== "undefined" && typeof navigator.canShare === "function");

  const frame = getFrame(frameId);
  const geo = layoutGeometry(layout);
  const [dateText] = useState(() =>
    new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }),
  );

  useEffect(() => {
    let alive = true;
    void loadDisplayFont().then((f) => alive && setFont(f));
    return () => {
      alive = false;
    };
  }, []);

  // Redraw the strip (without stickers; those are live DOM on top) whenever something changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !font) return;
    composeStrip(canvas, {
      layout,
      frame,
      shots,
      caption,
      dateText: showDate ? dateText : "",
      fontFamily: font,
      scale: PREVIEW_SCALE,
    });
  }, [layout, frame, shots, caption, showDate, dateText, font]);

  const addSticker = (stickerId: string) => {
    const uid = newId();
    // Scatter new stickers a little so they don't stack exactly.
    const n = stickers.length;
    const placed: PlacedSticker = {
      uid,
      stickerId,
      x: 0.3 + ((n * 0.17) % 0.4),
      y: 0.2 + ((n * 0.13) % 0.5),
      size: layout.cols > 1 || layout.aspect === 1 ? 0.16 : 0.24,
      rotation: ((n * 37) % 30) - 15,
    };
    setStickers((s) => [...s, placed]);
    setSelected(uid);
    setSave({ kind: "idle" });
  };

  const updateSticker = useCallback((uid: string, patch: Partial<PlacedSticker>) => {
    setStickers((list) => list.map((s) => (s.uid === uid ? { ...s, ...patch } : s)));
    setSave({ kind: "idle" });
  }, []);

  const removeSticker = useCallback((uid: string) => {
    setStickers((list) => list.filter((s) => s.uid !== uid));
    setSelected(null);
    setSave({ kind: "idle" });
  }, []);

  const renderFull = async () => {
    const out = document.createElement("canvas");
    composeStrip(out, {
      layout,
      frame,
      shots,
      caption,
      dateText: showDate ? dateText : "",
      fontFamily: font ?? "Georgia, serif",
      stickers,
      scale: 1,
    });
    return { blob: await canvasToBlob(out, "image/jpeg", 0.9), width: out.width, height: out.height };
  };

  const fileName = () => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `hasbia-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.jpg`;
  };

  const onSave = async () => {
    setSave({ kind: "saving" });
    try {
      const { blob, width, height } = await renderFull();
      await store.save({
        id: newId(),
        createdAt: Date.now(),
        blob,
        width,
        height,
        layoutId: layout.id,
        frameId: frame.id,
        filterId,
        caption,
      });
      setSave({ kind: "saved" });
    } catch (e) {
      setSave({ kind: "error", message: e instanceof Error ? e.message : "Could not save the strip." });
    }
  };

  const onDownload = async () => {
    const { blob } = await renderFull();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const onShare = async () => {
    const { blob } = await renderFull();
    const file = new File([blob], fileName(), { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "Our Hasbia strip" }).catch(() => undefined);
    } else {
      await onDownload();
    }
  };

  const tall = layout.cols === 1 && layout.rows > 1;

  return (
    <div className="animate-rise grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Strip */}
      <section aria-label="Your strip" className="flex justify-center">
        <div
          className="relative"
          style={{
            width: tall ? `min(100%, calc(78vh * ${geo.width / geo.height}))` : "min(100%, 720px)",
          }}
        >
          <div
            className="animate-develop relative overflow-visible rounded-[6px] shadow-lift"
            style={{ aspectRatio: `${geo.width} / ${geo.height}`, rotate: tall ? "-1.2deg" : "-0.6deg" }}
          >
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full rounded-[6px]" />
            <StickerLayer
              stickers={stickers}
              selected={selected}
              onSelect={setSelected}
              onChange={updateSticker}
              onRemove={removeSticker}
              aspect={geo.width / geo.height}
            />
          </div>
        </div>
      </section>

      {/* Tools */}
      <aside className="paper-card h-fit space-y-6 p-5 sm:p-6 lg:sticky lg:top-6">
        <div>
          <h1 className="font-display text-3xl font-semibold leading-tight">Make it yours</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Pick a frame, add a caption, and drop on stickers. Drag to move, use the pink handle to spin and resize.
          </p>
        </div>

        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Frame</h2>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7 lg:grid-cols-4">
            {FRAMES.map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  setFrameId(f.id);
                  setSave({ kind: "idle" });
                }}
                aria-pressed={f.id === frame.id}
                className="group flex flex-col items-center gap-1"
              >
                <span
                  className={`block h-12 w-full rounded-xl ring-2 transition ${
                    f.id === frame.id ? "ring-rose ring-offset-2" : "ring-ink/5 group-hover:ring-ink/15"
                  }`}
                  style={{ background: f.swatch }}
                />
                <span className={`text-[11px] font-semibold ${f.id === frame.id ? "text-rose-deep" : "text-ink-soft"}`}>
                  {f.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="caption" className="block text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">
            Caption
          </label>
          <input
            id="caption"
            value={caption}
            maxLength={36}
            onChange={(e) => {
              setCaption(e.target.value);
              setSave({ kind: "idle" });
            }}
            placeholder="say something cute"
            className="w-full rounded-2xl border-0 bg-paper px-4 py-3 font-display text-lg font-semibold placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:text-ink-faint focus:outline-2 focus:outline-rose"
          />
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-soft">
            <input
              type="checkbox"
              checked={showDate}
              onChange={(e) => setShowDate(e.target.checked)}
              className="h-4 w-4 accent-rose"
            />
            Add today&apos;s date
          </label>
        </div>

        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Stickers</h2>
          <div className="space-y-2 rounded-2xl bg-paper p-2">
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-8 lg:grid-cols-6">
              {STICKERS.filter((s) => s.kind !== "label").map((s) => (
                <button
                  key={s.id}
                  onClick={() => addSticker(s.id)}
                  title="Add sticker"
                  className="grid aspect-square place-items-center rounded-xl transition hover:-rotate-6 hover:scale-110 hover:bg-white"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={stickerPreview(s, 96)} alt={s.id.replace("e-", "")} className="h-9 w-9" />
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 border-t border-ink/5 pt-2">
              {STICKERS.filter((s) => s.kind === "label").map((s) => (
                <button
                  key={s.id}
                  onClick={() => addSticker(s.id)}
                  title="Add sticker"
                  className="rounded-full transition hover:-rotate-3 hover:scale-105"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={stickerPreview(s, 60, true)} alt={s.kind === "label" ? s.text : ""} className="h-9 w-auto" />
                </button>
              ))}
            </div>
          </div>
          {stickers.length > 0 && (
            <button
              onClick={() => {
                setStickers([]);
                setSelected(null);
              }}
              className="mt-2 text-xs font-semibold text-ink-faint underline underline-offset-2 hover:text-ink"
            >
              Clear stickers
            </button>
          )}
        </div>

        <div className="space-y-3 border-t border-ink/5 pt-5">
          {save.kind === "saved" ? (
            <div className="animate-rise rounded-2xl bg-sage/25 p-4 text-center">
              <p className="font-display text-xl font-semibold">{target.savedLabel}</p>
              <div className="mt-3 flex justify-center gap-2">
                <Link href={target.collectionHref} className="btn btn-ghost px-4 py-2 text-sm">
                  {target.collectionLabel}
                </Link>
                <button onClick={onRetake} className="btn btn-primary px-4 py-2 text-sm">
                  Take another
                </button>
              </div>
            </div>
          ) : (
            <>
              {target.extra}
              <button onClick={onSave} disabled={save.kind === "saving" || !font} className="btn btn-primary w-full py-4 text-lg">
                {save.kind === "saving" ? "Saving..." : target.saveLabel}
              </button>
            </>
          )}
          {save.kind === "error" && <p className="text-center text-sm text-rose-deep">{save.message}</p>}
          <div className="grid grid-cols-3 gap-2">
            <button onClick={onDownload} disabled={!font} className="btn btn-ghost py-2.5 text-sm">
              Download
            </button>
            <button onClick={onShare} disabled={!font || !canShare} className="btn btn-ghost py-2.5 text-sm">
              Share
            </button>
            <button onClick={onRetake} className="btn btn-ghost py-2.5 text-sm">
              Retake
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
