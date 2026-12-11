"use client";

import { useEffect, useRef, useState } from "react";
import { LIVES, TURN_SECONDS, type WordAssociationState } from "@/lib/games/wordAssociation";
import { Face, Panel, Timer, nameOf, type ViewProps } from "../common";

export function WordAssociationView({ conn, state, me, people, now, playing }: ViewProps<WordAssociationState>) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const myTurn = playing && state.turn === me && !state.finished;
  const last = state.chain[state.chain.length - 1];
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (myTurn) input.current?.focus();
  }, [myTurn]);

  // Anyone's screen can call time when the deadline passes (with leeway for clock skew).
  const timedOut = useRef(0);
  useEffect(() => {
    if (!playing || state.finished || state.deadline === 0 || now < state.deadline + 1200 || timedOut.current === state.deadline) return;
    timedOut.current = state.deadline;
    void conn.act({ type: "timeout" }, { quiet: true });
  }, [playing, state.finished, state.deadline, now, conn]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const w = text.trim();
    if (!w) return;
    setErr(null);
    // The reducer explains a refusal (repeat, too slow, not a word) in a toast.
    if (await conn.act({ type: "word", text: w })) setText("");
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <Panel>
        {!state.finished && (
          <>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <Face people={people} id={state.turn} size={22} /> {myTurn ? "Your turn!" : `${nameOf(people, state.turn, me)}'s turn`}
              </span>
              <div className="ml-auto w-44">
                <Timer deadline={state.deadline} now={now} total={TURN_SECONDS} />
              </div>
            </div>
            <p className="mt-4 text-sm text-ink-soft">Say a word that goes with…</p>
            <p className="font-display text-4xl font-semibold" data-testid="last-word">
              {last.word}
            </p>
          </>
        )}
        {myTurn && (
          <form onSubmit={send} className="mt-4 flex gap-2">
            <input
              ref={input}
              value={text}
              onChange={(e) => {
                setText(e.target.value.slice(0, 24));
                setErr(null);
              }}
              placeholder="One word"
              aria-label="Your word"
              className="min-w-0 flex-1 rounded-full bg-paper px-5 py-3 outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]"
            />
            <button disabled={!text.trim()} className="btn btn-primary px-5 py-3">
              Go
            </button>
          </form>
        )}
        {err && <p className="mt-2 text-sm font-semibold text-rose-deep">{err}</p>}
        <div className="mt-6">
          <h3 className="text-sm font-bold">The chain ({state.chain.length - 1} words)</h3>
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm" data-testid="word-chain">
            {state.chain.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-ink-faint">→</span>}
                <span className={`rounded-full px-2.5 py-1 font-semibold ${i === 0 ? "bg-butter/70" : c.by === me ? "bg-rose-soft" : "bg-paper"}`}>{c.word}</span>
              </span>
            ))}
          </p>
        </div>
      </Panel>
      <Panel>
        <h3 className="text-sm font-bold">Hearts</h3>
        <ul className="mt-2 space-y-2" data-testid="lives">
          {state.players.map((p) => (
            <li key={p} className={`flex items-center gap-2 text-sm ${state.lives[p] <= 0 ? "opacity-40" : ""}`}>
              <Face people={people} id={p} size={22} />
              <span className="flex-1 font-semibold">{nameOf(people, p, me)}</span>
              <span aria-label={`${state.lives[p]} hearts`}>{"❤️".repeat(Math.max(0, state.lives[p]))}{"🤍".repeat(LIVES - Math.max(0, state.lives[p]))}</span>
            </li>
          ))}
        </ul>
        {state.finished && state.winner && <p className="font-display mt-4 text-lg font-semibold">Last one standing: {nameOf(people, state.winner, me)}</p>}
      </Panel>
    </div>
  );
}
