"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DRAW_WORDS } from "@/lib/games/content/drawWords";
import { DRAW_SECONDS, wordShape, type DrawGuessState } from "@/lib/games/drawGuess";
import { DrawPad, type Stroke } from "../DrawPad";
import { Face, Panel, Scores, Timer, nameOf, type ViewProps } from "../common";

type Guess = { by: string; text: string | null; ok: boolean; at: number };

function threeWords(round: number) {
  const pool = DRAW_WORDS.slice();
  const out: string[] = [];
  while (out.length < 3) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return { round, words: out };
}

export function DrawGuessView({ conn, state, me, people, now, playing, flash }: ViewProps<DrawGuessState>) {
  const drawer = state.drawer;
  const amDrawer = drawer === me;
  const round = state.round;
  const [choices, setChoices] = useState(() => threeWords(round));
  // New words each round (generated on the drawer's screen only).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fresh random words when the round changes
    if (choices.round !== round) setChoices(threeWords(round));
  }, [round, choices.round]);
  const options = choices.round === round ? choices.words : null;
  const [strokes, setStrokes] = useState<{ round: number; list: Stroke[] }>({ round, list: [] });
  const [livePeer, setLivePeer] = useState<Stroke | null>(null);
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => (strokes.round === round ? strokes.list : []), [strokes, round]);
  const listRef = useRef(list);
  useEffect(() => {
    listRef.current = list;
  }, [list]);

  // The drawer's own word lives in their private turn for this round.
  const myWord = conn.turns.find((t) => t.user_id === me && t.kind === "secret" && t.round === round)?.payload.answer as string | undefined;

  // Live strokes over the members-only channel; late joiners ask the drawer for the picture so far.
  useEffect(() => {
    const offs = [
      conn.on("stroke", (p) => {
        if (p.round !== round) return;
        if (p.done) {
          setLivePeer(null);
          setStrokes((s) => (s.round === round ? { round, list: [...s.list, p.stroke as Stroke] } : { round, list: [p.stroke as Stroke] }));
        } else setLivePeer(p.stroke as Stroke);
      }),
      conn.on("canvas", (p) => {
        if (p.round === round) setStrokes({ round, list: p.strokes as Stroke[] });
      }),
      conn.on("hello", () => {
        if (amDrawer) conn.send("canvas", { round, strokes: listRef.current });
      }),
      conn.on("guess", (p) => setGuesses((g) => [...g.slice(-30), p as unknown as Guess])),
    ];
    if (!amDrawer) conn.send("hello", {});
    return () => offs.forEach((off) => off());
  }, [conn, round, amDrawer]);

  async function choose(word: string) {
    setBusy(true);
    try {
      await conn.addTurn("secret", { answer: word }, round, true);
      await conn.act({ type: "chosen", wordLength: wordShape(word) });
    } catch (e) {
      flash(e instanceof Error ? e.message : "Couldn't choose");
    } finally {
      setBusy(false);
    }
  }

  async function guess(e: React.FormEvent) {
    e.preventDefault();
    const g = text.trim();
    if (!g) return;
    setText("");
    try {
      const ok = await conn.checkGuess(round, g);
      const entry: Guess = { by: me, text: ok ? null : g, ok, at: Date.now() };
      setGuesses((x) => [...x.slice(-30), entry]);
      conn.send("guess", entry);
      if (ok) await conn.act({ type: "correct" });
    } catch (x) {
      flash(x instanceof Error ? x.message : "Couldn't check that guess");
    }
  }

  // End of round: the drawer reveals once everyone has it or time is up; anyone can if the drawer is gone.
  const revealed = useRef(-1);
  const everyone = state.correct.length >= state.players.length - 1;
  const late = state.deadline !== null && now > state.deadline + (amDrawer ? 0 : 4000);
  useEffect(() => {
    if (state.phase !== "drawing" || !playing || revealed.current === round) return;
    if (!(amDrawer && (everyone || late)) && !(!amDrawer && late)) return;
    revealed.current = round;
    void (async () => {
      let word = myWord;
      if (!word) {
        const turns = await conn.reveal(round);
        word = turns.find((t) => t.kind === "secret" && t.round === round)?.payload.answer as string | undefined;
      }
      if (word) await conn.act({ type: "reveal", word }, { quiet: true, reveal: round });
    })();
  }, [state.phase, playing, round, amDrawer, everyone, late, myWord, conn]);

  if (state.phase === "finished") return null;
  const shape = state.wordLength;
  const iGotIt = state.correct.includes(me);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">
            Round {round + 1} of {state.rounds}
          </p>
          <span className="flex items-center gap-1.5 text-sm text-ink-soft">
            <Face people={people} id={drawer} size={20} /> {amDrawer ? "You're drawing" : `${nameOf(people, drawer, me)} is drawing`}
          </span>
        </div>

        {state.phase === "choosing" &&
          (amDrawer && playing ? (
            <div className="rounded-2xl bg-paper p-6 text-center">
              <p className="font-display text-xl font-semibold">Pick a word to draw</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2" data-testid="word-choices">
                {(options ?? []).map((w) => (
                  <button key={w} disabled={busy} onClick={() => choose(w)} className="btn btn-primary px-5 py-3">
                    {w}
                  </button>
                ))}
                <button onClick={() => setChoices(threeWords(round))} className="btn btn-ghost px-4 py-3 text-sm">
                  ↻ Others
                </button>
              </div>
            </div>
          ) : (
            <div className="grid min-h-[280px] place-items-center rounded-2xl bg-paper text-center">
              <p className="font-display text-xl font-semibold text-ink-soft">{nameOf(people, drawer, me)} is picking a word…</p>
            </div>
          ))}

        {state.phase !== "choosing" && (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              {amDrawer || state.phase === "reveal" ? (
                <p className="font-display text-2xl font-semibold" data-testid="draw-word">
                  {state.phase === "reveal" ? `It was: ${state.word}` : myWord}
                </p>
              ) : (
                <p className="font-display text-2xl font-semibold tracking-[0.3em]" data-testid="word-shape" aria-label={`Word with ${shape?.join(" and ")} letters`}>
                  {shape?.map((n) => "_".repeat(n)).join("  ")}
                </p>
              )}
              {state.phase === "drawing" && state.deadline && (
                <div className="ml-auto w-48">
                  <Timer deadline={state.deadline} now={now} total={DRAW_SECONDS} />
                </div>
              )}
            </div>
            <DrawPad
              strokes={livePeer ? [...list, livePeer] : list}
              width={600}
              height={420}
              readOnly={!amDrawer || state.phase !== "drawing" || !playing}
              testId="draw-canvas"
              onStroke={(s, done) => {
                if (done) setStrokes({ round, list: [...list, s] });
                conn.send("stroke", { round, stroke: s, done });
              }}
              onUndo={() => {
                const next = list.slice(0, -1);
                setStrokes({ round, list: next });
                conn.send("canvas", { round, strokes: next });
              }}
              onClear={() => {
                setStrokes({ round, list: [] });
                conn.send("canvas", { round, strokes: [] });
              }}
            />
            {state.phase === "drawing" && !amDrawer && playing && (
              <form onSubmit={guess} className="mt-4 flex gap-2">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, 60))}
                  disabled={iGotIt}
                  placeholder={iGotIt ? "You got it! 🎉" : "Type your guess…"}
                  aria-label="Your guess"
                  className="min-w-0 flex-1 rounded-full bg-paper px-5 py-3 outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]"
                />
                <button disabled={iGotIt || !text.trim()} className="btn btn-primary px-5 py-3">
                  Guess
                </button>
              </form>
            )}
            {state.phase === "reveal" && playing && (
              <button onClick={() => conn.act({ type: "next" }, { quiet: true })} className="btn btn-primary mt-4 px-6 py-3">
                {round + 1 >= state.rounds ? "See results" : "Next round →"}
              </button>
            )}
          </>
        )}
      </Panel>
      <div className="space-y-4">
        <Scores people={people} scores={state.scores} me={me} highlight={state.correct} />
        <Panel>
          <h3 className="text-sm font-bold">Guesses</h3>
          <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-sm" data-testid="guess-feed">
            {guesses.map((g, i) => (
              <li key={i} className={g.ok ? "font-semibold text-[#2f6b3f]" : "text-ink-soft"}>
                {nameOf(people, g.by, me)}: {g.ok ? "got it! ✓" : g.text}
              </li>
            ))}
            {!guesses.length && <li className="text-ink-faint">No guesses yet.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
