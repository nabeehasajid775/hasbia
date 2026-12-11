"use client";

import { useEffect, useRef, useState } from "react";
import type { WouldYouRatherState } from "@/lib/games/wouldYouRather";
import { Face, Panel, Scores, Waiting, nameOf, type ViewProps } from "../common";

export function WouldYouRatherView({ conn, state, me, people, playing, flash }: ViewProps<WouldYouRatherState>) {
  const prompt = state.prompts[state.round];
  const myTurn = conn.turns.find((t) => t.user_id === me && t.round === state.round && t.kind === "answer");
  const myPick = (myTurn?.payload.pick as "A" | "B" | undefined) ?? null;
  const [busy, setBusy] = useState(false);
  const revealing = useRef(-1);

  async function pick(p: "A" | "B") {
    setBusy(true);
    try {
      await conn.addTurn("answer", { pick: p }, state.round, true);
      await conn.act({ type: "answered" });
    } catch (e) {
      flash(e instanceof Error ? e.message : "Couldn't save your pick");
    } finally {
      setBusy(false);
    }
  }

  // Once everyone has picked, open the private picks and reveal them (any player's screen can do it).
  const allIn = state.phase === "answering" && state.answered.length === state.players.length;
  useEffect(() => {
    if (!allIn || !playing || revealing.current === state.round) return;
    revealing.current = state.round;
    void (async () => {
      const turns = await conn.reveal(state.round);
      const picks: Record<string, "A" | "B"> = {};
      for (const t of turns) if (t.round === state.round && t.kind === "answer") picks[t.user_id] = t.payload.pick as "A" | "B";
      await conn.act({ type: "reveal", picks }, { quiet: true });
    })();
  }, [allIn, playing, state.round, conn]);

  if (state.phase === "finished") return null;
  const picks = state.revealed;
  const side = (s: "A" | "B") => (picks ? state.players.filter((p) => picks[p] === s) : []);

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_260px]">
      <Panel>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">
          Round {state.round + 1} of {state.prompts.length} · Would you rather…
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
          {(["A", "B"] as const).map((s, i) => (
            <div key={s} className={`contents`}>
              {i === 1 && <span className="font-display self-center text-center text-xl font-semibold text-ink-faint">or</span>}
              <button
                disabled={!playing || busy || Boolean(myPick) || state.phase !== "answering"}
                onClick={() => pick(s)}
                aria-pressed={myPick === s}
                data-testid={`wyr-${s}`}
                className={`font-display min-h-[120px] rounded-[22px] p-5 text-left text-xl font-semibold transition ${myPick === s ? "bg-rose text-white" : s === "A" ? "bg-butter/60 hover:bg-butter" : "bg-lilac/50 hover:bg-lilac/80"}`}
              >
                {prompt[i]}
                {picks && (
                  <span className="mt-3 flex flex-wrap gap-1">
                    {side(s).map((p) => (
                      <span key={p} className="flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 font-sans text-xs text-ink">
                        <Face people={people} id={p} size={16} /> {nameOf(people, p, me)}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            </div>
          ))}
        </div>
        <div className="mt-5">
          {state.phase === "answering" ? (
            <>
              <p className="mb-2 text-sm text-ink-soft">{myPick ? "Locked in. Waiting for the others…" : "Pick in secret. Everyone's choice shows at once."}</p>
              <Waiting people={people} ids={state.players} done={state.answered} me={me} verb="picked" />
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-display text-lg font-semibold" data-testid="wyr-result">
                {side("A").length === side("B").length ? "Split down the middle!" : side("A").length === state.players.length || side("B").length === state.players.length ? "Totally in sync! 💞" : "The majority has spoken."}
              </p>
              {playing && (
                <button onClick={() => conn.act({ type: "next" }, { quiet: true })} className="btn btn-primary ml-auto px-5 py-2.5">
                  {state.round + 1 >= state.prompts.length ? "See results" : "Next question →"}
                </button>
              )}
            </div>
          )}
        </div>
      </Panel>
      <div>
        <h3 className="mb-2 text-sm font-bold">In sync with the majority</h3>
        <Scores people={people} scores={state.syncPoints} me={me} />
      </div>
    </div>
  );
}
