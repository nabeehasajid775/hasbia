"use client";

import { useEffect, useState } from "react";
import { WHEEL_DECKS, type WheelDeck } from "@/lib/games/content/spinWheel";
import type { SpinWheelState } from "@/lib/games/spinWheel";
import { Panel, Scores, nameOf, type ViewProps } from "../common";

const COLORS = ["#ffd3dc", "#ffe08a", "#cfe6d3", "#e2d7fa", "#ffd2b0", "#c9e4f2", "#f7c6d9", "#e9f0c9"];
const SPIN_MS = 3200;

export function SpinWheelView({ conn, state, me, people, playing }: ViewProps<SpinWheelState>) {
  const n = state.segments.length;
  const seg = 360 / n;
  // The wheel keeps turning forward: each spin adds whole turns plus the offset to land on its segment.
  const [angle, setAngle] = useState(0);
  const [landed, setLanded] = useState<number | null>(null);
  // Keyed on the spin number, so the same spin echoed back over Realtime doesn't restart the animation.
  const spinNo = state.spin?.spinNo ?? 0;
  const spinIndex = state.spin?.index ?? 0;
  const spinTurns = state.spin?.turns ?? 0;
  useEffect(() => {
    if (!spinNo) return;
    const target = 360 - (spinIndex * seg + seg / 2);
    const id = requestAnimationFrame(() => {
      setLanded(null);
      setAngle((a) => a - (a % 360) + spinTurns * 360 + target);
    });
    const t = setTimeout(() => setLanded(spinNo), SPIN_MS);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(t);
    };
  }, [spinNo, spinIndex, spinTurns, seg]);

  const turnOf = state.players[state.turn];
  const spinning = state.spin && landed !== state.spin.spinNo;
  const item = state.spin ? state.segments[state.spin.index] : null;

  const gradient = state.segments.map((_, i) => `${COLORS[i % COLORS.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(", ");

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_260px]">
      <Panel className="flex flex-col items-center">
        <div className="flex flex-wrap justify-center gap-1.5">
          {(Object.keys(WHEEL_DECKS) as WheelDeck[]).map((d) => (
            <button
              key={d}
              disabled={!playing || Boolean(state.spin)}
              onClick={() => conn.act({ type: "deck", deck: d })}
              aria-pressed={state.deck === d}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${state.deck === d ? "bg-ink text-white" : "bg-paper text-ink-soft"}`}
            >
              {WHEEL_DECKS[d].label}
            </button>
          ))}
        </div>
        <div className="relative mt-6 h-72 w-72 sm:h-80 sm:w-80">
          <span className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 text-3xl drop-shadow" aria-hidden="true">
            ▼
          </span>
          <div
            className="h-full w-full rounded-full border-8 border-white shadow-lift"
            style={{ background: `conic-gradient(${gradient})`, transform: `rotate(${angle}deg)`, transition: `transform ${SPIN_MS}ms cubic-bezier(0.17, 0.67, 0.21, 1)` }}
            data-testid="wheel"
          >
            {state.segments.map((s, i) => (
              <span
                key={i}
                className="absolute left-1/2 top-1/2 block w-[45%] origin-left truncate pl-8 text-[10px] font-bold text-ink/70 sm:text-[11px]"
                style={{ transform: `rotate(${i * seg + seg / 2 - 90}deg)` }}
              >
                {s}
              </span>
            ))}
          </div>
        </div>
        <div className="mt-6 min-h-[110px] w-full max-w-md text-center">
          {state.spin && !spinning ? (
            <div data-testid="spin-result">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-rose-deep">{nameOf(people, state.spin.by, me)} got</p>
              <p className="font-display mt-1 text-2xl font-semibold">{item}</p>
              {playing && (
                <div className="mt-3 flex justify-center gap-2">
                  <button onClick={() => conn.act({ type: "resolve", result: "done" })} className="btn btn-primary px-5 py-2.5">
                    ✓ Done it
                  </button>
                  <button onClick={() => conn.act({ type: "resolve", result: "skipped" })} className="btn btn-ghost px-5 py-2.5">
                    Skip
                  </button>
                </div>
              )}
            </div>
          ) : spinning ? (
            <p className="font-display text-xl font-semibold text-ink-soft">Spinning…</p>
          ) : (
            <>
              <p className="font-display text-xl font-semibold">{turnOf === me ? "Your spin!" : `${nameOf(people, turnOf, me)}'s spin`}</p>
              {playing && turnOf === me && (
                <button onClick={() => conn.act({ type: "spin" })} className="btn btn-primary mt-3 px-8 py-3">
                  🎡 Spin
                </button>
              )}
            </>
          )}
        </div>
      </Panel>
      <div className="space-y-4">
        <div>
          <h3 className="mb-2 text-sm font-bold">Done</h3>
          <Scores people={people} scores={state.done} me={me} label="done" />
        </div>
        {state.log.length > 0 && (
          <Panel>
            <h3 className="text-sm font-bold">So far</h3>
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs text-ink-soft">
              {[...state.log].reverse().map((l, i) => (
                <li key={i}>
                  {l.result === "done" ? "✅" : "⏭️"} <b>{nameOf(people, l.by, me)}</b>: {l.item}
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {playing && (
          <button onClick={() => conn.act({ type: "end" })} className="btn btn-ghost w-full py-2.5 text-sm">
            End game
          </button>
        )}
      </div>
    </div>
  );
}
