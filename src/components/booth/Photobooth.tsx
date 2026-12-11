"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { capturePhoto } from "@/lib/booth/compose";
import { FILTERS, cssFilter, cssVignette, getFilter, type BoothFilter } from "@/lib/booth/filters";
import { LAYOUTS, getLayout } from "@/lib/booth/layouts";
import { beep, shutter, unlockAudio } from "@/lib/booth/sound";
import { Decorator } from "./Decorator";
import { SpaceSaveTarget } from "./SpaceSaveTarget";
import type { SpaceTarget } from "@/lib/booth/spaceStore";
import { usePref } from "./prefs";
import { useCamera } from "./useCamera";

type Phase = "setup" | "shooting" | "decorate";

const TIMERS = [3, 5, 10];
const GRAIN_URL =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0.9 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Photobooth({ space }: { space?: SpaceTarget } = {}) {
  const camera = useCamera();
  const { videoRef } = camera;
  const [layoutId, setLayoutId] = usePref("layout", LAYOUTS[0].id);
  const [filterId, setFilterId] = usePref("filter", FILTERS[0].id);
  const [timer, setTimer] = usePref("timer", 3);
  const [mirror, setMirror] = usePref("mirror", true);
  const [sound, setSound] = usePref("sound", true);

  const layout = getLayout(layoutId);
  const filter = getFilter(filterId);

  const [phase, setPhase] = useState<Phase>("setup");
  const [shots, setShots] = useState<HTMLCanvasElement[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Small live snapshot for the filter thumbnails.
  useEffect(() => {
    if (camera.status !== "live" || phase !== "setup") return;
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 90;
    const ctx = canvas.getContext("2d");
    const grab = () => {
      const v = videoRef.current;
      if (!ctx || !v || !v.videoWidth) return;
      const aspect = 4 / 3;
      let cw = v.videoWidth;
      let ch = cw / aspect;
      if (ch > v.videoHeight) {
        ch = v.videoHeight;
        cw = ch * aspect;
      }
      ctx.save();
      if (mirror) {
        ctx.translate(120, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, (v.videoWidth - cw) / 2, (v.videoHeight - ch) / 2, cw, ch, 0, 0, 120, 90);
      ctx.restore();
      setSnapshot(canvas.toDataURL("image/jpeg", 0.7));
    };
    const first = setTimeout(grab, 400);
    const id = setInterval(grab, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [camera.status, phase, mirror, videoRef]);

  const runSession = useCallback(async () => {
    if (sound) unlockAudio();
    cancelRef.current = false;
    setShots([]);
    setPhase("shooting");
    const taken: HTMLCanvasElement[] = [];
    for (let i = 0; i < layout.shots; i++) {
      for (let n = timer; n > 0; n--) {
        if (cancelRef.current) return;
        setCount(n);
        if (sound) beep(n === 1);
        await sleep(1000);
      }
      if (cancelRef.current) return;
      setCount(null);
      const video = videoRef.current;
      if (!video) return;
      try {
        const shot = capturePhoto(video, layout.aspect, filter, mirror);
        taken.push(shot);
        setShots([...taken]);
        setFlashKey((k) => k + 1);
        if (sound) shutter();
      } catch {
        cancelRef.current = true;
        setPhase("setup");
        return;
      }
      await sleep(i === layout.shots - 1 ? 900 : 1100);
    }
    if (!cancelRef.current) setPhase("decorate");
  }, [layout, timer, filter, mirror, sound, videoRef]);

  const cancel = () => {
    cancelRef.current = true;
    setCount(null);
    setShots([]);
    setPhase("setup");
  };

  const onUpload = async (files: FileList | null) => {
    setUploadError(null);
    if (!files || files.length === 0) return;
    const images = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) {
      setUploadError("Those files are not images.");
      return;
    }
    try {
      const loaded = await Promise.all(images.slice(0, layout.shots).map(loadImage));
      const out: HTMLCanvasElement[] = [];
      for (let i = 0; i < layout.shots; i++) {
        out.push(capturePhoto(loaded[i % loaded.length], layout.aspect, filter, false));
      }
      setShots(out);
      setPhase("decorate");
    } catch {
      setUploadError("One of those images could not be opened.");
    }
  };

  const retake = () => {
    setShots([]);
    setPhase("setup");
  };

  // Camera must stay mounted while decorating, so retakes are instant; just hide it.
  const showCamera = phase !== "decorate";
  const live = camera.status === "live";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-8">
      <div className={showCamera ? "grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8" : "hidden"}>
        {/* Camera */}
        <section aria-label="Camera" className="animate-rise">
          <div
            className="relative mx-auto w-full overflow-hidden rounded-[28px] bg-ink shadow-lift ring-8 ring-white"
            style={{ aspectRatio: String(layout.aspect), maxHeight: "72vh" }}
          >
            <video
              ref={videoRef}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ filter: cssFilter(filter), transform: mirror ? "scaleX(-1)" : undefined }}
              playsInline
              muted
              autoPlay
            />
            <FilterOverlays filter={filter} />

            {!live && (
              <CameraGate
                status={camera.status}
                error={camera.error}
                onStart={() => camera.start()}
                onUpload={() => fileRef.current?.click()}
              />
            )}

            {phase === "shooting" && (
              <>
                {count !== null && (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center">
                    <span
                      key={`${shots.length}-${count}`}
                      className="font-display animate-pop text-[min(34vw,220px)] font-bold leading-none text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.45)]"
                    >
                      {count}
                    </span>
                  </div>
                )}
                <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/35 px-4 py-2 text-sm font-semibold text-white backdrop-blur">
                  Photo {Math.min(shots.length + 1, layout.shots)} of {layout.shots}
                  <span className="flex gap-1">
                    {Array.from({ length: layout.shots }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-2 w-2 rounded-full ${i < shots.length ? "bg-butter" : "bg-white/40"}`}
                      />
                    ))}
                  </span>
                </div>
                <button
                  onClick={cancel}
                  className="btn absolute bottom-4 right-4 bg-black/40 px-4 py-2 text-sm text-white backdrop-blur hover:bg-black/55"
                >
                  Stop
                </button>
              </>
            )}
            {flashKey > 0 && <div key={flashKey} className="animate-flash pointer-events-none absolute inset-0 bg-white" />}
          </div>

          {/* Shots taken so far */}
          {phase === "shooting" && shots.length > 0 && (
            <div className="mt-4 flex justify-center gap-3">
              {shots.map((s, i) => (
                <ShotThumb key={i} canvas={s} index={i} />
              ))}
            </div>
          )}
        </section>

        {/* Controls */}
        <aside className="paper-card h-fit space-y-6 p-5 sm:p-6 lg:sticky lg:top-6">
          <div>
            <h1 className="font-display text-3xl font-semibold leading-tight">Photobooth</h1>
            <p className="mt-1 text-sm text-ink-soft">Pick a layout and a look, then strike a pose.</p>
          </div>

          <fieldset disabled={phase === "shooting"} className="min-w-0">
            <legend className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Layout</legend>
            <div className="grid grid-cols-4 gap-2">
              {LAYOUTS.map((l) => (
                <button
                  key={l.id}
                  onClick={() => setLayoutId(l.id)}
                  aria-pressed={l.id === layout.id}
                  title={`${l.name}: ${l.description}`}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 px-1 py-2 transition ${
                    l.id === layout.id ? "border-rose bg-rose-soft/40" : "border-transparent bg-paper hover:bg-paper-deep"
                  }`}
                >
                  <LayoutIcon cols={l.cols} rows={l.rows} square={l.aspect === 1} />
                  <span className="text-[11px] font-semibold leading-tight text-ink-soft">{l.name}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset disabled={phase === "shooting"} className="min-w-0">
            <legend className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Filter</legend>
            <div className="no-scrollbar -mx-2 flex gap-2 overflow-x-auto px-2 pb-1 pt-1 lg:grid lg:grid-cols-3 lg:overflow-visible">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilterId(f.id)}
                  aria-pressed={f.id === filter.id}
                  className="group flex shrink-0 flex-col items-center gap-1"
                >
                  <span
                    className={`relative block h-14 w-[74px] overflow-hidden rounded-xl ring-2 transition lg:w-full ${
                      f.id === filter.id ? "ring-rose ring-offset-2" : "ring-transparent group-hover:ring-ink/10"
                    }`}
                  >
                    {snapshot ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={snapshot} alt="" className="h-full w-full object-cover" style={{ filter: cssFilter(f) }} />
                    ) : (
                      <span
                        className="block h-full w-full bg-[linear-gradient(135deg,#ffd3dc,#ffb37a_50%,#9bc9a5)]"
                        style={{ filter: cssFilter(f) }}
                      />
                    )}
                    <FilterOverlays filter={f} small />
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${f.id === filter.id ? "text-rose-deep" : "text-ink-soft"}`}
                  >
                    {f.name}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset disabled={phase === "shooting"} className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3">
            <legend className="sr-only">Options</legend>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Timer</span>
              <div className="flex rounded-full bg-paper p-1">
                {TIMERS.map((t) => (
                  <button
                    key={t}
                    onClick={() => setTimer(t)}
                    aria-pressed={timer === t}
                    className={`rounded-full px-3 py-1 text-sm font-bold transition ${
                      timer === t ? "bg-white text-ink shadow-sm" : "text-ink-faint hover:text-ink"
                    }`}
                  >
                    {t}s
                  </button>
                ))}
              </div>
            </div>
            <Toggle label="Mirror" on={mirror} onChange={setMirror} />
            <Toggle label="Sound" on={sound} onChange={setSound} />
          </fieldset>

          {camera.devices.length > 1 && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Camera</span>
              <select
                className="w-full rounded-xl border-0 bg-paper px-3 py-2 text-sm font-semibold"
                value={camera.deviceId ?? ""}
                onChange={(e) => camera.start(e.target.value)}
                disabled={phase === "shooting"}
              >
                {camera.devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Camera ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="space-y-3">
            <button
              onClick={runSession}
              disabled={!live || phase === "shooting"}
              className="btn btn-primary w-full py-4 text-lg"
            >
              <CameraIcon />
              {phase === "shooting" ? "Smile!" : `Take ${layout.shots === 1 ? "a photo" : `${layout.shots} photos`}`}
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={phase === "shooting"}
              className="w-full text-center text-sm font-semibold text-ink-soft underline decoration-ink/20 underline-offset-4 hover:text-ink"
            >
              or use photos from your device
            </button>
            {uploadError && <p className="text-center text-sm text-rose-deep">{uploadError}</p>}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void onUpload(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {space ? (
            <p className="border-t border-ink/5 pt-4 text-xs leading-relaxed text-ink-faint">
              Strips you save go to{" "}
              <Link href={`/s/${space.id}/booth/collection`} className="font-semibold text-ink-soft underline underline-offset-2">
                {space.name}&apos;s collection
              </Link>
              , where everyone in the Space can see them.
            </p>
          ) : (
            <p className="border-t border-ink/5 pt-4 text-xs leading-relaxed text-ink-faint">
              Photos never leave your device. Strips you save live in{" "}
              <Link href="/booth/collection" className="font-semibold text-ink-soft underline underline-offset-2">
                My strips
              </Link>{" "}
              on this browser.
            </p>
          )}
        </aside>
      </div>

      {phase === "decorate" && shots.length > 0 && (
        space ? (
          <SpaceSaveTarget space={space}>
            {(store, target) => <Decorator layout={layout} filterId={filter.id} shots={shots} onRetake={retake} store={store} target={target} />}
          </SpaceSaveTarget>
        ) : (
          <Decorator layout={layout} filterId={filter.id} shots={shots} onRetake={retake} />
        )
      )}
    </div>
  );
}

function FilterOverlays({ filter, small = false }: { filter: BoothFilter; small?: boolean }) {
  return (
    <>
      {filter.tint && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundColor: filter.tint.color, opacity: filter.tint.opacity, mixBlendMode: filter.tint.blend }}
        />
      )}
      {filter.vignette && (
        <div className="pointer-events-none absolute inset-0" style={{ background: cssVignette(filter.vignette) }} />
      )}
      {filter.grain && !small && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-overlay"
          style={{ backgroundImage: GRAIN_URL, opacity: filter.grain * 2.2 }}
        />
      )}
    </>
  );
}

function CameraGate({
  status,
  error,
  onStart,
  onUpload,
}: {
  status: string;
  error: string | null;
  onStart: () => void;
  onUpload: () => void;
}) {
  const starting = status === "starting";
  const blocked = status === "insecure" || status === "unavailable";
  return (
    <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_30%_20%,#4a2f3a,#2b1b17_70%)] p-4 text-center text-white sm:p-6">
      <div className="max-w-sm">
        <div className="mx-auto mb-5 hidden h-20 w-20 place-items-center rounded-[26px] sm:grid bg-white/10 ring-1 ring-white/20">
          <span className="animate-wiggle text-4xl" aria-hidden="true">
            📸
          </span>
        </div>
        <h2 className="font-display text-xl font-semibold sm:text-3xl">
          {error ? "Camera needs a hand" : "Ready for your close-up?"}
        </h2>
        <p className="mt-1 text-xs text-white/75 sm:mt-2 sm:text-sm">
          {error ?? "Hasbia asks your browser for the camera. Nothing leaves this device until you choose to save it."}
        </p>
        <div className="mt-3 flex flex-col items-center gap-2 sm:mt-6 sm:gap-3">
          {!blocked && (
            <button onClick={onStart} disabled={starting} className="btn btn-primary px-7 py-3 text-base">
              {starting ? "Starting camera..." : error ? "Try again" : "Turn on camera"}
            </button>
          )}
          <button onClick={onUpload} className="text-sm font-semibold text-white/80 underline underline-offset-4 hover:text-white">
            Use photos from your device instead
          </button>
        </div>
      </div>
    </div>
  );
}

function ShotThumb({ canvas, index }: { canvas: HTMLCanvasElement; index: number }) {
  const [src] = useState(() => canvas.toDataURL("image/jpeg", 0.6));
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`Photo ${index + 1}`}
      className="animate-develop h-16 w-auto rounded-lg bg-white p-1 shadow-paper sm:h-20"
      style={{ rotate: `${index % 2 ? 3 : -3}deg` }}
    />
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex items-center gap-2 text-sm font-semibold text-ink-soft"
    >
      <span className={`relative h-6 w-10 rounded-full transition ${on ? "bg-sage" : "bg-ink/15"}`}>
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`}
        />
      </span>
      {label}
    </button>
  );
}

function LayoutIcon({ cols, rows, square }: { cols: number; rows: number; square: boolean }) {
  const cellW = square ? 22 : cols === 1 ? 14 : 10;
  const cellH = square ? 22 : cols === 1 ? 7 : 7.5;
  const gap = 2;
  const pad = 3;
  const w = pad * 2 + cols * cellW + (cols - 1) * gap;
  const h = pad * 2 + rows * cellH + (rows - 1) * gap + (square ? 7 : 5);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-10 w-auto" aria-hidden="true">
      <rect width={w} height={h} rx="2.5" fill="white" stroke="#e6d6c8" />
      {Array.from({ length: rows * cols }).map((_, i) => (
        <rect
          key={i}
          x={pad + (i % cols) * (cellW + gap)}
          y={pad + Math.floor(i / cols) * (cellH + gap)}
          width={cellW}
          height={cellH}
          rx="1.2"
          fill="#ffb37a"
          opacity={0.55 + (i % 3) * 0.15}
        />
      ))}
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.2-1.6A1.5 1.5 0 0 1 10.5 4h3a1.5 1.5 0 0 1 1.2.6L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-8Z" />
      <circle cx="12" cy="12.5" r="3.5" />
    </svg>
  );
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}
