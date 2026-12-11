"use client";

import { useState } from "react";
import { MAX_LINE, type FinishStoryState } from "@/lib/games/finishStory";
import { Face, Panel, nameOf, type ViewProps } from "../common";

export function FinishStoryView({ conn, state, me, people, playing }: ViewProps<FinishStoryState>) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const turnOf = state.players[state.turn];
  const myTurn = playing && !state.finished && turnOf === me;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <Panel>
        <div className="relative rounded-[18px] bg-[#fff8ec] px-6 py-6 shadow-paper" style={{ backgroundImage: "repeating-linear-gradient(transparent 0 31px, rgba(43,32,26,0.07) 31px 32px)" }}>
          {state.title && <h2 className="font-display mb-2 text-2xl font-semibold">{state.title}</h2>}
          <div className="font-display space-y-1 text-lg leading-8" data-testid="story">
            <p className="text-ink-soft">{state.opening}</p>
            {state.lines.map((l, i) => (
              <p key={i} title={nameOf(people, l.by, me)}>
                {l.text}
                <span className="ml-1 inline-block align-middle">
                  <Face people={people} id={l.by} size={16} />
                </span>
              </p>
            ))}
          </div>
        </div>
        {!state.finished ? (
          <>
            <p className="mt-4 text-sm font-semibold text-ink-soft">
              {myTurn ? "Your turn: add the next sentence." : `${nameOf(people, turnOf, me)} is writing…`} · {state.lines.length}/{state.maxLines} lines
            </p>
            {myTurn && (
              <form
                className="mt-2 flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (text.trim().length < 2) return;
                  if (await conn.act({ type: "line", text })) setText("");
                }}
              >
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, MAX_LINE))}
                  placeholder="And then…"
                  aria-label="Your sentence"
                  className="min-w-0 flex-1 rounded-full bg-paper px-5 py-3 outline-none focus:shadow-[inset_0_0_0_2px_var(--color-rose)]"
                />
                <button disabled={text.trim().length < 2} className="btn btn-primary px-5 py-3">
                  Add
                </button>
                <button type="button" onClick={() => conn.act({ type: "pass" })} className="btn btn-ghost px-4 py-3">
                  Pass
                </button>
              </form>
            )}
            {playing && state.lines.length > 0 && (
              <button onClick={() => conn.act({ type: "end" })} className="btn btn-ghost mt-3 px-4 py-2 text-sm">
                The end
              </button>
            )}
          </>
        ) : (
          state.players.includes(me) &&
          !state.title && (
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (title.trim()) void conn.act({ type: "title", title });
              }}
            >
              <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 60))} placeholder="Give your story a title" aria-label="Story title" className="min-w-0 flex-1 rounded-full bg-paper px-5 py-3 outline-none" />
              <button disabled={!title.trim()} className="btn btn-primary px-5 py-3">
                Save title
              </button>
            </form>
          )
        )}
      </Panel>
      <Panel>
        <h3 className="text-sm font-bold">Writers</h3>
        <ul className="mt-2 space-y-2 text-sm">
          {state.players.map((p, i) => (
            <li key={p} className="flex items-center gap-2">
              <Face people={people} id={p} size={22} />
              <span className="flex-1 font-semibold">{nameOf(people, p, me)}</span>
              <span className="text-xs text-ink-faint">{state.lines.filter((l) => l.by === p).length} lines</span>
              {i === state.turn && !state.finished && <span>✏️</span>}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
