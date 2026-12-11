"use client";

import { useEffect, useRef, useState } from "react";
import { QUESTION_SECONDS, points, questionFor, type QuickQuizState } from "@/lib/games/quickQuiz";
import { Face, Panel, Scores, Timer, Waiting, nameOf, type ViewProps } from "../common";

const LETTERS = ["A", "B", "C", "D"];

export function QuickQuizView({ conn, state, me, people, now, playing, flash }: ViewProps<QuickQuizState>) {
  const q = questionFor(state);
  const round = state.round;
  const mine = conn.turns.find((t) => t.user_id === me && t.kind === "answer" && t.round === round);
  const myPick = mine ? (mine.payload.pick as number) : null;
  const [busy, setBusy] = useState(false);

  async function answer(i: number) {
    setBusy(true);
    try {
      await conn.addTurn("answer", { pick: i }, round, true);
      await conn.act({ type: "answered" });
    } catch (e) {
      flash(e instanceof Error ? e.message : "Couldn't save your answer");
    } finally {
      setBusy(false);
    }
  }

  // Reveal when everyone has answered or the clock runs out (with a little leeway for clock skew).
  const revealed = useRef(-1);
  const answered = Object.keys(state.answerTimes);
  const allIn = state.players.every((p) => p in state.answerTimes);
  const timeUp = now > state.deadline + 800;
  useEffect(() => {
    if (state.phase !== "question" || !playing || revealed.current === round || !(allIn || timeUp)) return;
    revealed.current = round;
    void (async () => {
      const turns = await conn.reveal(round);
      const picks: Record<string, number | null> = {};
      for (const t of turns) if (t.kind === "answer" && t.round === round) picks[t.user_id] = t.payload.pick as number;
      await conn.act({ type: "reveal", picks }, { quiet: true });
    })();
  }, [state.phase, playing, round, allIn, timeUp, conn]);

  if (state.phase === "finished") return null;
  const rev = state.revealed;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <Panel>
        <div className="flex items-center gap-3">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">
            Question {round + 1} of {state.questionIds.length}
          </p>
          {state.phase === "question" && (
            <div className="ml-auto w-44">
              <Timer deadline={state.deadline} now={now} total={QUESTION_SECONDS} />
            </div>
          )}
        </div>
        <p className="font-display mt-3 text-2xl font-semibold" data-testid="quiz-question">
          {q.q}
        </p>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const correct = rev && i === q.answer;
            const who = rev ? state.players.filter((p) => rev[p] === i) : [];
            return (
              <button
                key={i}
                disabled={!playing || busy || myPick !== null || state.phase !== "question" || now > state.deadline}
                onClick={() => answer(i)}
                aria-pressed={myPick === i}
                data-testid={`quiz-option-${i}`}
                className={`flex min-h-[64px] items-center gap-3 rounded-2xl px-4 py-3 text-left font-semibold transition ${correct ? "bg-sage text-white" : myPick === i ? "bg-rose text-white" : rev ? "bg-paper text-ink-faint" : "bg-paper hover:bg-paper-deep"}`}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/70 text-sm font-bold text-ink">{LETTERS[i]}</span>
                <span className="flex-1">{o}</span>
                {who.map((p) => (
                  <Face key={p} people={people} id={p} size={20} />
                ))}
              </button>
            );
          })}
        </div>
        <div className="mt-5">
          {state.phase === "question" ? (
            <Waiting people={people} ids={state.players} done={answered} me={me} />
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <ul className="flex flex-wrap gap-2 text-sm" data-testid="quiz-points">
                {state.players.map((p) => {
                  const pts = points(rev?.[p] === q.answer, state.answerTimes[p]);
                  return (
                    <li key={p} className={`rounded-full px-3 py-1 font-semibold ${pts ? "bg-sage/40 text-[#2f6b3f]" : "bg-paper text-ink-faint"}`}>
                      {nameOf(people, p, me)} {pts ? `+${pts}` : "+0"}
                    </li>
                  );
                })}
              </ul>
              {playing && (
                <button onClick={() => conn.act({ type: "next" }, { quiet: true })} className="btn btn-primary ml-auto px-5 py-2.5">
                  {round + 1 >= state.questionIds.length ? "See results" : "Next question →"}
                </button>
              )}
            </div>
          )}
        </div>
      </Panel>
      <Scores people={people} scores={state.scores} me={me} />
    </div>
  );
}
