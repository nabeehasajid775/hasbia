"use client";

import { useEffect, useRef, useState } from "react";
import type { KnowMeState } from "@/lib/games/knowMe";
import { Face, Panel, Scores, Waiting, nameOf, type ViewProps } from "../common";

export function KnowMeView({ conn, state, me, people, playing, flash }: ViewProps<KnowMeState>) {
  const round = state.round;
  const subject = state.subject;
  const amSubject = subject === me;
  const prompt = state.prompts[round];
  const mine = conn.turns.find((t) => t.user_id === me && t.kind === "answer" && t.round === round);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [ticks, setTicks] = useState<{ round: number; ids: string[] }>({ round, ids: [] });
  const picked = ticks.round === round ? ticks.ids : [];

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await conn.addTurn("answer", { text: text.trim().slice(0, 120) }, round, true);
      await conn.act({ type: "answered" });
      setText("");
    } catch (x) {
      flash(x instanceof Error ? x.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  const revealing = useRef(-1);
  const allIn = state.phase === "answering" && state.answered.length === state.players.length;
  useEffect(() => {
    if (!allIn || !playing || revealing.current === round) return;
    revealing.current = round;
    void (async () => {
      const turns = await conn.reveal(round);
      const answers: Record<string, string> = {};
      for (const t of turns) if (t.kind === "answer" && t.round === round) answers[t.user_id] = String(t.payload.text ?? "");
      await conn.act({ type: "reveal", answers }, { quiet: true });
    })();
  }, [allIn, playing, round, conn]);

  if (state.phase === "finished") return null;
  const subjectName = nameOf(people, subject, me);
  const ask = amSubject ? prompt : prompt.replace(/\bmy\b/gi, `${subjectName}'s`).replace(/\bI\b/g, `${subjectName}`).replace(/\bme\b/gi, subjectName);
  const rev = state.revealed;
  const guessers = state.players.filter((p) => p !== subject);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <Panel>
        <div className="flex items-center gap-2">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">
            Round {round + 1} of {state.rounds}
          </p>
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-butter/60 px-3 py-1 text-xs font-bold">
            <Face people={people} id={subject} size={18} /> Spotlight: {subjectName}
          </span>
        </div>
        <p className="font-display mt-3 text-2xl font-semibold" data-testid="knowme-prompt">
          {ask}
        </p>
        {state.phase === "answering" && (
          <>
            {playing && !mine ? (
              <form onSubmit={send} className="mt-4 flex gap-2">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, 120))}
                  placeholder={amSubject ? "Your honest answer" : `What will ${subjectName} say?`}
                  aria-label="Your answer"
                  className="min-w-0 flex-1 rounded-full bg-paper px-5 py-3 outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]"
                />
                <button disabled={busy || !text.trim()} className="btn btn-primary px-5 py-3">
                  Lock in
                </button>
              </form>
            ) : (
              <p className="mt-4 rounded-2xl bg-paper px-4 py-3 text-sm text-ink-soft">{mine ? `Locked in: “${mine.payload.text as string}”. Answers show once everyone is in.` : "Watching…"}</p>
            )}
            <div className="mt-4">
              <Waiting people={people} ids={state.players} done={state.answered} me={me} />
            </div>
          </>
        )}
        {rev && (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl bg-rose-soft p-4" data-testid="knowme-truth">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-deep">{amSubject ? "You said" : `${subjectName} said`}</p>
              <p className="font-display text-xl font-semibold">{rev[subject]}</p>
            </div>
            <ul className="space-y-2" data-testid="knowme-guesses">
              {guessers.map((p) => {
                const ok = state.judged?.includes(p);
                const on = picked.includes(p);
                return (
                  <li key={p} className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${ok ? "bg-sage/40" : "bg-paper"}`}>
                    <Face people={people} id={p} size={26} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-ink-soft">{nameOf(people, p, me)} guessed</span>
                      <span className="block font-semibold">{rev[p]}</span>
                    </span>
                    {state.phase === "judging" && amSubject && playing ? (
                      <button
                        onClick={() => setTicks({ round, ids: on ? picked.filter((x) => x !== p) : [...picked, p] })}
                        aria-pressed={on}
                        aria-label={`Count ${nameOf(people, p)}'s guess`}
                        className={`rounded-full px-3 py-1.5 text-sm font-bold ${on ? "bg-sage text-white" : "bg-white text-ink-soft"}`}
                      >
                        {on ? "✓ Close enough" : "Count it?"}
                      </button>
                    ) : state.phase === "scored" ? (
                      <span className="text-lg">{ok ? "✅" : "❌"}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {state.phase === "judging" &&
              (amSubject && playing ? (
                <button onClick={() => conn.act({ type: "judge", correct: picked })} className="btn btn-primary px-5 py-2.5">
                  Done judging
                </button>
              ) : (
                <p className="text-sm text-ink-soft">{subjectName} is deciding which guesses count…</p>
              ))}
            {state.phase === "scored" && playing && (
              <button onClick={() => conn.act({ type: "next" }, { quiet: true })} className="btn btn-primary px-5 py-2.5">
                {round + 1 >= state.rounds ? "See results" : "Next round →"}
              </button>
            )}
          </div>
        )}
      </Panel>
      <Scores people={people} scores={state.scores} me={me} />
    </div>
  );
}
