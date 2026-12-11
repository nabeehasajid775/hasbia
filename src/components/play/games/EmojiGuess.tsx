"use client";

import { useState } from "react";
import { isCorrect, puzzleFor, type EmojiGuessState } from "@/lib/games/emojiGuess";
import { Face, Panel, Scores, nameOf, type ViewProps } from "../common";

export function EmojiGuessView({ conn, state, me, people, playing, flash }: ViewProps<EmojiGuessState>) {
  const p = puzzleFor(state);
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const solved = state.solved.includes(me);

  async function guess(e: React.FormEvent) {
    e.preventDefault();
    const g = text.trim();
    if (!g) return;
    if (!isCorrect(state.puzzleIds[state.round], g)) {
      setWrong(g);
      return;
    }
    setText("");
    setWrong(null);
    const ok = await conn.act({ type: "guess", text: g }, { quiet: true });
    if (!ok) flash("Someone moved at the same time, try again");
  }

  if (state.phase === "finished") return null;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <Panel className="text-center">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">
          Puzzle {state.round + 1} of {state.puzzleIds.length}
          {state.hints > 0 && ` · ${p.category}`}
        </p>
        <p className="mt-4 text-6xl tracking-widest sm:text-7xl" data-testid="emoji-puzzle">
          {p.emoji}
        </p>
        {state.hints > 1 && state.phase === "guessing" && (
          <p className="mt-3 text-sm text-ink-soft">
            Starts with <b className="text-ink">{p.answer.replace(/^the\s+/i, "").charAt(0).toUpperCase()}</b> · {p.answer.split(" ").length} word{p.answer.split(" ").length > 1 ? "s" : ""}
          </p>
        )}
        {state.phase === "reveal" ? (
          <div className="mt-5" data-testid="emoji-answer">
            <p className="font-display text-3xl font-semibold">{p.answer}</p>
            {playing && (
              <button onClick={() => conn.act({ type: "next" }, { quiet: true })} className="btn btn-primary mt-4 px-6 py-3">
                {state.round + 1 >= state.puzzleIds.length ? "See results" : "Next puzzle →"}
              </button>
            )}
          </div>
        ) : solved ? (
          <p className="font-display mt-5 text-xl font-semibold text-[#2f6b3f]">You got it! Waiting for the others…</p>
        ) : (
          playing && (
            <form onSubmit={guess} className="mx-auto mt-5 flex max-w-md gap-2">
              <input
                value={text}
                onChange={(e) => {
                  setText(e.target.value.slice(0, 80));
                  setWrong(null);
                }}
                placeholder="Film, song, food, phrase…"
                aria-label="Your answer"
                className={`min-w-0 flex-1 rounded-full bg-paper px-5 py-3 outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)] ${wrong ? "shadow-[inset_0_0_0_2px_var(--color-rose-deep)]" : ""}`}
              />
              <button disabled={!text.trim()} className="btn btn-primary px-5 py-3">
                Guess
              </button>
            </form>
          )
        )}
        {wrong && <p className="mt-2 text-sm font-semibold text-rose-deep">Not quite. Try again!</p>}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {state.solved.map((s, i) => (
            <span key={s} className="flex items-center gap-1.5 rounded-full bg-sage/40 px-3 py-1 text-xs font-semibold text-[#2f6b3f]">
              <Face people={people} id={s} size={18} /> {i + 1}. {nameOf(people, s, me)}
            </span>
          ))}
        </div>
        {state.phase === "guessing" && playing && (
          <div className="mt-5 flex justify-center gap-2">
            <button onClick={() => conn.act({ type: "hint" }, { quiet: true })} disabled={state.hints >= 2} className="btn btn-ghost px-4 py-2 text-sm">
              💡 Hint ({2 - state.hints} left)
            </button>
            <button onClick={() => conn.act({ type: "reveal" }, { quiet: true })} className="btn btn-ghost px-4 py-2 text-sm">
              Give up & reveal
            </button>
          </div>
        )}
      </Panel>
      <Scores people={people} scores={state.scores} me={me} />
    </div>
  );
}
