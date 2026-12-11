"use client";

import { markOf, type TicTacToeState } from "@/lib/games/tictactoe";
import { Face, Panel, Scores, nameOf, type ViewProps } from "../common";

export function TicTacToeView({ conn, state, me, people, playing }: ViewProps<TicTacToeState>) {
  const mine = markOf(state, me);
  const xIndex = state.game % 2 === 1 ? 0 : 1;
  const whoHas = (m: "X" | "O") => (m === "X" ? state.players[xIndex] : state.players[1 - xIndex]);
  const turnPlayer = whoHas(state.turn);
  const winnerId = state.winner && state.winner !== "draw" ? whoHas(state.winner) : null;

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_260px]">
      <Panel className="flex flex-col items-center">
        <p className="font-display text-xl font-semibold" data-testid="ttt-status">
          {state.winner === "draw"
            ? "It's a draw!"
            : winnerId
              ? `${nameOf(people, winnerId, me)} ${winnerId === me ? "win" : "wins"}! 🎉`
              : turnPlayer === me
                ? `Your turn (${state.turn})`
                : `${nameOf(people, turnPlayer, me)}'s turn (${state.turn})`}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2" role="grid" aria-label="Board">
          {state.board.map((c, i) => {
            const win = state.line?.includes(i);
            const can = playing && !state.winner && !c && state.turn === mine;
            return (
              <button
                key={i}
                aria-label={`Square ${i + 1}${c ? ` ${c}` : ""}`}
                disabled={!can}
                onClick={() => conn.act({ type: "place", cell: i })}
                className={`font-display grid h-24 w-24 place-items-center rounded-2xl text-5xl font-semibold transition sm:h-28 sm:w-28 ${win ? "bg-rose text-white" : "bg-paper"} ${can ? "hover:bg-rose-soft" : ""} ${c === "X" ? "text-rose-deep" : "text-[#5b7fc7]"} ${win ? "!text-white" : ""}`}
              >
                {c}
              </button>
            );
          })}
        </div>
        {state.winner && playing && (
          <button onClick={() => conn.act({ type: "rematch" })} className="btn btn-primary mt-5 px-6 py-3">
            Rematch (sides swap)
          </button>
        )}
      </Panel>
      <div className="space-y-3">
        <Panel>
          <h3 className="text-sm font-bold">Players</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {(["X", "O"] as const).map((m) => (
              <li key={m} className="flex items-center gap-2">
                <span className={`font-display w-6 text-xl font-semibold ${m === "X" ? "text-rose-deep" : "text-[#5b7fc7]"}`}>{m}</span>
                <Face people={people} id={whoHas(m)} size={22} /> {nameOf(people, whoHas(m), me)}
              </li>
            ))}
          </ul>
        </Panel>
        <div>
          <h3 className="mb-2 text-sm font-bold">Wins · game {state.game}</h3>
          <Scores people={people} scores={state.tally} me={me} label="wins" />
        </div>
      </div>
    </div>
  );
}
