"use client";
/* eslint-disable @next/next/no-img-element */

import { useMemo, useRef, useState } from "react";
import { EDGE_FRACTION, PARTS, type CreatureLabState, type CreaturePart } from "@/lib/games/creatureLab";
import { uploadToSpace } from "@/lib/items/media";
import { useSignedUrls } from "@/lib/items/useSignedUrls";
import { Spinner } from "@/components/ui/form";
import { DrawPad, type DrawPadHandle, type Stroke } from "../DrawPad";
import { Face, Panel, nameOf, type ViewProps } from "../common";

const W = 480;
const H = 320;
const LABEL: Record<CreaturePart, string> = { head: "head", body: "body", legs: "legs" };

function toBlob(c: HTMLCanvasElement) {
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read the drawing"))), "image/png"));
}

export function CreatureLabView({ conn, state, me, people, playing, flash }: ViewProps<CreatureLabState>) {
  const part = PARTS[state.current] as CreaturePart | undefined;
  const artist = part ? state.artists[part] : null;
  const myTurn = playing && state.phase === "drawing" && artist === me;
  const prev = state.current > 0 ? PARTS[state.current - 1] : null;
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const pad = useRef<DrawPadHandle>(null);
  const spaceId = conn.session!.space_id;

  async function submit() {
    if (!part || !pad.current) return;
    if (!strokes.length) return flash("Draw something first!");
    setBusy(true);
    try {
      const c = pad.current.toCanvas();
      const path = await uploadToSpace(conn.supabase, spaceId, await toBlob(c), "png");
      // Only a thin strip from the bottom is shown to the next artist.
      const stripH = Math.round(c.height * EDGE_FRACTION);
      const strip = document.createElement("canvas");
      strip.width = c.width;
      strip.height = stripH;
      strip.getContext("2d")!.drawImage(c, 0, c.height - stripH, c.width, stripH, 0, 0, c.width, stripH);
      const edge = strip.toDataURL("image/png");
      await conn.addTurn("drawing", { part, path }, 0, true);
      const last = state.current === PARTS.length - 1;
      await conn.act({ type: "submit", part, edge }, last ? { reveal: 0 } : {});
      setStrokes([]);
    } catch (e) {
      flash(e instanceof Error ? e.message : "Couldn't send your drawing");
    } finally {
      setBusy(false);
    }
  }

  // At the reveal, every part's full drawing becomes readable.
  const drawings = useMemo(() => {
    const out: Partial<Record<CreaturePart, string>> = {};
    for (const t of conn.turns) if (t.kind === "drawing" && typeof t.payload.path === "string") out[t.payload.part as CreaturePart] = t.payload.path;
    return out;
  }, [conn.turns]);
  const revealed = state.phase !== "drawing";
  const paths = revealed ? PARTS.map((p) => drawings[p]).filter((x): x is string => Boolean(x)) : [];
  const urls = useSignedUrls(paths);
  const allLoaded = revealed && PARTS.every((p) => drawings[p] && urls[drawings[p]!]);

  async function saveToRoom() {
    setBusy(true);
    try {
      const imgs = await Promise.all(PARTS.map(async (p) => createImageBitmap(await (await fetch(urls[drawings[p]!])).blob())));
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H * 3;
      const g = c.getContext("2d")!;
      imgs.forEach((im, i) => g.drawImage(im, 0, i * H, W, H));
      const blob = await toBlob(c);
      const path = await uploadToSpace(conn.supabase, spaceId, blob, "png");
      const { error } = await conn.supabase.from("items").insert({
        space_id: spaceId,
        author_id: me,
        kind: "photo",
        data: { path, width: W, height: H * 3, caption: state.name ? `${state.name} 🐙` : "Our creature 🐙" } as never,
        wall: { x: 80 + Math.round(Math.random() * 900), y: 60 + Math.round(Math.random() * 300), rotation: Math.round(Math.random() * 8 - 4), z: Date.now() % 100000 } as never,
      });
      if (error) throw new Error(error.message);
      flash("Pinned to your Room wall 🐙");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Couldn't save it");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <Panel>
        {!revealed ? (
          <>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">
              Part {state.current + 1} of 3 · the {part && LABEL[part]}
            </p>
            {myTurn ? (
              <>
                <p className="font-display mt-1 text-xl font-semibold">Draw the {part && LABEL[part]}!</p>
                <p className="text-sm text-ink-soft">{prev ? `You can only see the bottom edge of the ${LABEL[prev]} above. Connect to it!` : "Start at the top. The next artist only sees your bottom edge."}</p>
                <div className="mx-auto mt-4 max-w-[520px]">
                  {prev && state.edges[prev] && <img src={state.edges[prev]} alt={`Edge of the ${prev}`} className="block w-full rounded-t-2xl opacity-80" data-testid="edge-strip" />}
                  <DrawPad ref={pad} strokes={strokes} width={W} height={H} testId="creature-canvas" onStroke={(s, done) => done && setStrokes((x) => [...x, s])} onUndo={() => setStrokes((x) => x.slice(0, -1))} onClear={() => setStrokes([])} />
                </div>
                <button onClick={submit} disabled={busy} className="btn btn-primary mt-4 px-6 py-3">
                  {busy && <Spinner />} Done, pass it on
                </button>
              </>
            ) : (
              <div className="mt-3 grid min-h-[280px] place-items-center rounded-2xl bg-paper p-6 text-center">
                <div>
                  <p className="text-5xl">🙈</p>
                  <p className="font-display mt-2 text-xl font-semibold">{artist && nameOf(people, artist, me)} is drawing the {part && LABEL[part]}…</p>
                  <p className="text-sm text-ink-soft">No peeking. You&apos;ll all meet the creature together.</p>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center" data-testid="creature-reveal">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">It&apos;s alive!</p>
            <p className="font-display mt-1 text-3xl font-semibold">{state.name ?? "Meet your creature"}</p>
            <div className="mt-4 w-full max-w-[400px] overflow-hidden rounded-2xl shadow-lift">
              {PARTS.map((p) =>
                drawings[p] && urls[drawings[p]!] ? <img key={p} src={urls[drawings[p]!]} alt={`The ${p}`} className="block w-full" /> : <div key={p} className="aspect-[3/2] animate-pulse bg-paper" />,
              )}
            </div>
            {playing && state.phase === "reveal" && (
              <div className="mt-5 w-full max-w-md space-y-3">
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim()) void conn.act({ type: "name", name: name.trim() });
                  }}
                >
                  <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder="Name your creature" aria-label="Creature name" className="min-w-0 flex-1 rounded-full bg-paper px-5 py-3 outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]" />
                  <button disabled={!name.trim()} className="btn btn-ghost px-4 py-3">
                    Name it
                  </button>
                </form>
                <div className="flex flex-wrap justify-center gap-2">
                  <button onClick={saveToRoom} disabled={busy || !allLoaded} className="btn btn-ghost px-5 py-3">
                    {busy ? <Spinner /> : "📌"} Pin to the Room
                  </button>
                  <button onClick={() => conn.act({ type: "finish" })} className="btn btn-primary px-5 py-3">
                    Finish
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Panel>
      <Panel>
        <h3 className="text-sm font-bold">Artists</h3>
        <ul className="mt-2 space-y-2 text-sm">
          {PARTS.map((p, i) => (
            <li key={p} className="flex items-center gap-2">
              <span className="w-12 font-semibold capitalize">{p}</span>
              <Face people={people} id={state.artists[p]} size={22} />
              <span className="flex-1">{nameOf(people, state.artists[p], me)}</span>
              <span>{i < state.current ? "✓" : i === state.current && !revealed ? "✏️" : ""}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
