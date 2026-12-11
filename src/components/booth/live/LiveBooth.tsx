"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { capturePhoto } from "@/lib/booth/compose";
import { FILTERS, cssFilter, getFilter } from "@/lib/booth/filters";
import { LIVE_LAYOUTS, boothLayoutFor, combineFrames, getLiveLayout, type LiveLayoutId } from "@/lib/booth/live/layouts";
import { LiveMesh, MAX_LIVE, type Participant, type PeerView } from "@/lib/booth/live/mesh";
import { ImageAssembler, canvasToJpeg, sendImage, type Control } from "@/lib/booth/live/wire";
import { beep, shutter, unlockAudio } from "@/lib/booth/sound";
import { useCamera } from "../useCamera";
import { Decorator } from "../Decorator";
import { SpaceSaveTarget } from "../SpaceSaveTarget";
import { useLobbyAdvert } from "./LiveLobby";

type Props = { space: { id: string; name: string; me: string }; myName: string; session: string };
type Phase = "camera" | "lobby" | "shooting" | "collecting" | "decorate";
type Go = Extract<Control, { t: "go" }>;

const COUNTDOWN = 3;
const GAP_MS = 1200;

export default function LiveBooth({ space, myName, session }: Props) {
  const camera = useCamera();
  const supabase = useMemo(() => createClient(), []);
  const [clientId] = useState(() => crypto.randomUUID());
  const [joinedAt] = useState(() => Date.now());
  const meshRef = useRef<LiveMesh | null>(null);
  const [roster, setRoster] = useState<Participant[]>([]);
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [channel, setChannel] = useState<"joining" | "joined" | "error">("joining");
  const [phase, setPhase] = useState<Phase>("camera");
  const [layoutId, setLayoutId] = useState<LiveLayoutId>("side");
  const [filterId, setFilterId] = useState("natural");
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [shots, setShots] = useState<HTMLCanvasElement[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const assembler = useRef(new ImageAssembler());
  const frames = useRef(new Map<string, HTMLCanvasElement>()); // host: `${shot}:${clientId}`
  const combined = useRef(new Map<number, HTMLCanvasElement>()); // guests
  const goRef = useRef<Go | null>(null);
  const prevRoster = useRef<Participant[]>([]);

  const me: Participant = useMemo(() => ({ clientId, userId: space.me, name: myName, joinedAt }), [clientId, space.me, myName, joinedAt]);
  const hostId = roster[0]?.clientId ?? clientId;
  const isHost = hostId === clientId;
  const admitted = roster.slice(0, MAX_LIVE);
  const full = roster.length > 0 && !admitted.some((p) => p.clientId === clientId);
  const connected = peers.filter((p) => p.state === "connected");
  const hostName = roster[0]?.name ?? myName;

  useLobbyAdvert(space.id, isHost && phase !== "camera" ? { session, host: myName, count: Math.min(roster.length, MAX_LIVE) } : null);

  const say = useCallback((t: string) => {
    setToast(t);
    setTimeout(() => setToast((x) => (x === t ? null : x)), 3500);
  }, []);

  // ---------- capture one frame at a scheduled local time ----------
  const shootAt = useCallback(
    async (go: Go, localStart: number, host: string) => {
      const layout = getLiveLayout(go.layout);
      const filter = getFilter(go.filter);
      setPhase("shooting");
      for (let i = 0; i < go.shots; i++) {
        const shotAt = localStart + go.countdown * 1000 + i * (go.countdown * 1000 + go.gap);
        for (let n = go.countdown; n > 0; n--) {
          const wait = shotAt - n * 1000 - Date.now();
          if (wait > 0) await new Promise((r) => setTimeout(r, wait));
          if (goRef.current !== go) return;
          setCount(n);
          beep(n === 1);
        }
        const wait = shotAt - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (goRef.current !== go) return;
        setCount(null);
        setFlash((f) => f + 1);
        shutter();
        const video = camera.videoRef.current;
        let frame: HTMLCanvasElement | null = null;
        try {
          frame = video ? capturePhoto(video, layout.panelAspect, filter, true) : null;
        } catch {
          frame = null;
        }
        if (host === clientId) {
          if (frame) frames.current.set(`${i}:${clientId}`, frame);
        } else if (frame) {
          const ch = meshRef.current?.channelTo(host);
          if (ch) void sendImage(ch, `f:${i}:${clientId}`, await canvasToJpeg(frame)).catch(() => undefined);
        }
      }
      setPhase("collecting");
      setStatus(host === clientId ? "Putting your photo together…" : `Sending your photo to ${hostName}…`);
    },
    [camera.videoRef, clientId, hostName],
  );

  // ---------- host: wait for everyone's frames, combine, share ----------
  const finishAsHost = useCallback(
    async (go: Go) => {
      const deadline = Date.now() + 10_000;
      const need = () => go.order.flatMap((id) => Array.from({ length: go.shots }, (_, i) => `${i}:${id}`));
      while (Date.now() < deadline && need().some((k) => !frames.current.has(k))) await new Promise((r) => setTimeout(r, 150));
      if (goRef.current !== go) return;
      const names = go.order.map((id) => roster.find((p) => p.clientId === id)?.name ?? "Someone");
      const out: HTMLCanvasElement[] = [];
      for (let i = 0; i < go.shots; i++) {
        out.push(combineFrames(go.layout as LiveLayoutId, go.order.map((id) => frames.current.get(`${i}:${id}`) ?? null), names));
      }
      setStatus("Sending the photos to everyone…");
      await Promise.all(
        go.order
          .filter((id) => id !== clientId)
          .map(async (id) => {
            const ch = meshRef.current?.channelTo(id);
            if (!ch) return;
            for (let i = 0; i < out.length; i++) await sendImage(ch, `c:${i}`, await canvasToJpeg(out[i], 0.9)).catch(() => undefined);
          }),
      );
      setShots(out);
      setOrder(go.order);
      setStatus(null);
      setPhase("decorate");
    },
    [clientId, roster],
  );

  // ---------- messages from peers ----------
  const onMessage = useCallback(
    async (from: string, msg: Control) => {
      const mesh = meshRef.current;
      if (!mesh) return;
      if (msg.t === "settings" && from === mesh.hostId()) {
        setLayoutId(msg.layout as LiveLayoutId);
        setFilterId(msg.filter);
      } else if (msg.t === "go" && from === mesh.hostId()) {
        goRef.current = msg;
        combined.current.clear();
        setLayoutId(msg.layout as LiveLayoutId);
        setFilterId(msg.filter);
        void shootAt(msg, mesh.toLocal(from, msg.startAt), from);
      } else if (msg.t === "cancel") {
        goRef.current = null;
        setCount(null);
        setPhase("lobby");
        setStatus(null);
      } else if (msg.t === "chunk") {
        const img = await assembler.current.add(msg);
        if (!img) return;
        if (msg.key.startsWith("f:")) {
          const [, i, id] = msg.key.split(":");
          frames.current.set(`${i}:${id}`, img);
        } else if (msg.key.startsWith("c:")) {
          const i = Number(msg.key.slice(2));
          combined.current.set(i, img);
          const go = goRef.current;
          if (go && combined.current.size === go.shots) {
            setShots(Array.from({ length: go.shots }, (_, k) => combined.current.get(k)!));
            setOrder(go.order);
            setStatus(null);
            setPhase("decorate");
          }
        }
      }
    },
    [shootAt],
  );
  const onMessageRef = useRef(onMessage);
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  // ---------- join once the camera is on ----------
  useEffect(() => {
    if (camera.status !== "live") return;
    const stream = camera.videoRef.current?.srcObject as MediaStream | null;
    if (!stream) return;
    const mesh = new LiveMesh(supabase, `space:${space.id}:live:${session}`, me, stream, {
      roster: setRoster,
      peers: setPeers,
      message: (from, msg) => void onMessageRef.current(from, msg),
      channel: setChannel,
    });
    meshRef.current = mesh;
    void mesh.join();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- entering the lobby once connected to signaling
    setPhase("lobby");
    return () => {
      mesh.leave();
      meshRef.current = null;
    };
  }, [camera.status, camera.videoRef, supabase, space.id, session, me]);

  // Tell people when someone leaves; host re-sends settings to newcomers.
  useEffect(() => {
    const gone = prevRoster.current.filter((p) => !roster.some((r) => r.clientId === p.clientId) && p.clientId !== clientId);
    gone.forEach((p) => say(`${p.name} left the booth`));
    prevRoster.current = roster;
  }, [roster, clientId, say]);
  useEffect(() => {
    if (isHost) meshRef.current?.send("all", { t: "settings", layout: layoutId, filter: filterId });
  }, [isHost, layoutId, filterId, connected.length]);

  // ---------- host actions ----------
  function start() {
    const mesh = meshRef.current;
    if (!mesh || !isHost) return;
    unlockAudio();
    frames.current.clear();
    const go: Go = {
      t: "go",
      startAt: Date.now() + 1200,
      shots: getLiveLayout(layoutId).shots,
      countdown: COUNTDOWN,
      gap: GAP_MS,
      layout: layoutId,
      filter: filterId,
      order: [clientId, ...connected.map((p) => p.clientId)],
    };
    goRef.current = go;
    mesh.send("all", go);
    void shootAt(go, go.startAt, clientId).then(() => finishAsHost(go));
  }
  function backToLobby() {
    goRef.current = null;
    setShots([]);
    setPhase("lobby");
    if (isHost) meshRef.current?.send("all", { t: "cancel" });
  }

  // ---------- render ----------
  const filter = getFilter(filterId);
  const tiles: { id: string; name: string; me?: boolean; stream?: MediaStream | null; state?: PeerView["state"] }[] = [
    { id: clientId, name: myName, me: true },
    ...admitted
      .filter((p) => p.clientId !== clientId)
      .map((p) => {
        const peer = peers.find((x) => x.clientId === p.clientId);
        return { id: p.clientId, name: p.name, stream: peer?.stream ?? null, state: peer?.state ?? "connecting" };
      }),
  ];
  const inviteUrl = typeof window !== "undefined" ? window.location.href : "";

  if (phase === "decorate" && shots.length) {
    return (
      <div className="pb-10">
        <p className="mb-3 text-center text-sm text-ink-soft">
          Taken together by {order.map((id) => roster.find((p) => p.clientId === id)?.name ?? (id === clientId ? myName : "someone")).join(" & ")}. Everyone can decorate and save their own copy.
        </p>
        <SpaceSaveTarget space={space}>
          {(store, target) => (
            <Decorator layout={boothLayoutFor(layoutId, Math.max(1, order.length))} filterId={filterId} shots={shots} onRetake={backToLobby} store={store} target={target} />
          )}
        </SpaceSaveTarget>
      </div>
    );
  }

  return (
    <div className="pb-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold">Live booth</h2>
          <p className="text-sm text-ink-soft">
            {phase === "camera"
              ? "Turn on your camera to join."
              : isHost
                ? "You're the host: pick a layout and a filter, then start when everyone's in."
                : `${hostName} is hosting. They'll start the countdown.`}
          </p>
        </div>
        <span
          data-testid="live-status"
          className={`rounded-full px-3 py-1.5 text-sm font-semibold shadow-paper ${channel === "error" ? "bg-rose-soft text-rose-deep" : "bg-white/80 text-ink-soft"}`}
        >
          {phase === "camera" ? "Camera off" : channel === "error" ? "Can't reach Hasbia. Retrying…" : channel === "joining" ? "Joining…" : `${tiles.length} in the booth`}
        </span>
      </div>

      {full && (
        <p className="mb-4 rounded-2xl bg-butter/60 p-4 font-semibold">This live booth is full ({MAX_LIVE} people). Start another one from the Booth page.</p>
      )}

      <div className={`grid gap-3 ${tiles.length > 2 ? "grid-cols-2" : tiles.length === 2 ? "sm:grid-cols-2" : ""}`}>
        {tiles.map((t) => (
          <div key={t.id} className="relative aspect-[4/3] overflow-hidden rounded-[24px] bg-ink shadow-lift" data-testid={t.me ? "tile-me" : "tile-peer"}>
            {t.me ? (
              <video ref={camera.videoRef} muted playsInline autoPlay className="h-full w-full object-cover" style={{ filter: cssFilter(filter), transform: "scaleX(-1)" }} />
            ) : (
              <RemoteVideo stream={t.stream ?? null} filter={cssFilter(filter)} />
            )}
            <span className="absolute bottom-3 left-3 rounded-full bg-black/45 px-3 py-1 text-sm font-semibold text-white backdrop-blur">
              {t.name}
              {t.me && " (you)"}
              {t.id === hostId && " · host"}
            </span>
            {!t.me && t.state !== "connected" && (
              <div className="absolute inset-0 grid place-items-center bg-ink/60 text-center text-white" data-testid="peer-state">
                <div>
                  <p className="text-3xl">{t.state === "failed" ? "📡" : "⏳"}</p>
                  <p className="mt-2 font-semibold">
                    {t.state === "reconnecting" ? "Reconnecting…" : t.state === "failed" ? "Couldn't connect" : "Connecting…"}
                  </p>
                  {t.state === "failed" && <p className="mt-1 max-w-xs px-4 text-xs text-white/80">Some networks block direct video. Try another Wi-Fi, or set up a TURN server (see README).</p>}
                </div>
              </div>
            )}
            {t.me && phase === "camera" && (
              <div className="absolute inset-0 grid place-items-center bg-ink/80 p-6 text-center text-white">
                <div>
                  <p className="text-4xl">📷</p>
                  {camera.error && <p className="mt-2 max-w-xs text-sm text-white/85">{camera.error}</p>}
                  <button onClick={() => camera.start()} disabled={camera.status === "starting"} className="btn btn-primary mt-4 px-6 py-3">
                    {camera.status === "starting" ? "Starting camera…" : camera.error ? "Try again" : "Turn on camera"}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {phase !== "camera" && tiles.length === 1 && (
          <div className="grid aspect-[4/3] place-items-center rounded-[24px] border-2 border-dashed border-ink/15 p-6 text-center">
            <div>
              <p className="text-4xl">💌</p>
              <p className="font-display mt-2 text-xl font-semibold">Waiting for your people</p>
              <p className="mt-1 text-sm text-ink-soft">They can join from the Booth page in {space.name}, or with this link:</p>
              <button onClick={() => navigator.clipboard.writeText(inviteUrl).then(() => say("Link copied"))} className="btn btn-ghost mt-3 px-4 py-2 text-sm">
                Copy booth link
              </button>
            </div>
          </div>
        )}
      </div>

      {(phase === "shooting" || phase === "collecting") && (
        <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center">
          {count !== null && (
            <span key={`${flash}-${count}`} className="font-display animate-pop text-[min(40vw,260px)] font-bold leading-none text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.55)]" data-testid="live-count">
              {count}
            </span>
          )}
          {flash > 0 && <span key={flash} className="animate-flash absolute inset-0 bg-white" />}
          {status && <span className="absolute bottom-24 rounded-full bg-ink px-5 py-2.5 font-semibold text-white shadow-lift">{status}</span>}
        </div>
      )}

      {phase === "lobby" && !full && (
        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_auto]">
          <div className="space-y-4">
            <fieldset disabled={!isHost}>
              <legend className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Layout{!isHost && ` (chosen by ${hostName})`}</legend>
              <div className="flex flex-wrap gap-2">
                {LIVE_LAYOUTS.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => setLayoutId(l.id)}
                    aria-pressed={layoutId === l.id}
                    className={`rounded-2xl px-4 py-2.5 text-left transition disabled:cursor-default ${layoutId === l.id ? "bg-rose-soft shadow-[inset_0_0_0_2px_var(--color-rose)]" : "bg-white/80 hover:bg-white"}`}
                  >
                    <span className="block text-sm font-bold">{l.name}</span>
                    <span className="block text-xs text-ink-soft">{l.description}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset disabled={!isHost}>
              <legend className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">Filter</legend>
              <div className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFilterId(f.id)}
                    aria-pressed={filterId === f.id}
                    className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${filterId === f.id ? "bg-ink text-white" : "bg-white/80 text-ink-soft hover:bg-white"}`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
          <div className="flex flex-col items-stretch justify-end gap-2">
            {isHost ? (
              <button onClick={start} disabled={!connected.length} className="btn btn-primary px-8 py-4 text-lg">
                {connected.length ? `Start the countdown` : "Waiting for someone…"}
              </button>
            ) : (
              <p className="rounded-2xl bg-white/80 px-4 py-3 text-center text-sm font-semibold text-ink-soft">Waiting for {hostName} to start</p>
            )}
            <Link href={`/s/${space.id}/booth`} className="btn btn-ghost px-6 py-2.5 text-sm">
              Leave live booth
            </Link>
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-[70] mx-auto max-w-sm rounded-2xl bg-ink px-4 py-3 text-center text-sm font-semibold text-white shadow-lift sm:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

function RemoteVideo({ stream, filter }: { stream: MediaStream | null; filter: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = stream;
    if (stream) void v.play().catch(() => undefined);
  }, [stream]);
  return <video ref={ref} playsInline autoPlay muted className="h-full w-full object-cover" style={{ filter, transform: "scaleX(-1)" }} data-testid="remote-video" />;
}
