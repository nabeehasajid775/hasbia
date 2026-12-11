import { assert, type GameDef, type PlayerId } from "./types";

export type Mark = "X" | "O";
export interface TicTacToeState {
  players: [PlayerId, PlayerId]; // players[0] is X in game 1; sides swap each rematch
  board: (Mark | null)[];
  turn: Mark;
  winner: Mark | "draw" | null;
  line: number[] | null;
  tally: Record<PlayerId, number>;
  game: number;
}
export type TicTacToeMove = { type: "place"; cell: number } | { type: "rematch" };

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function markOf(state: TicTacToeState, player: PlayerId): Mark | null {
  const xIndex = state.game % 2 === 1 ? 0 : 1;
  if (state.players[xIndex] === player) return "X";
  if (state.players[1 - xIndex] === player) return "O";
  return null;
}

function judge(board: (Mark | null)[]): { winner: Mark | "draw" | null; line: number[] | null } {
  for (const l of LINES) {
    const [a, b, c] = l;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return { winner: board[a], line: l };
  }
  return { winner: board.every(Boolean) ? "draw" : null, line: null };
}

export const ticTacToe: GameDef<TicTacToeState, TicTacToeMove> = {
  key: "tic_tac_toe",
  name: "Tic-Tac-Toe",
  tagline: "Three in a row. Rematches swap who goes first.",
  emoji: "⭕",
  minPlayers: 2,
  maxPlayers: 2,
  setup(players) {
    assert(players.length === 2, "Tic-Tac-Toe needs exactly 2 players");
    return {
      players: [players[0], players[1]],
      board: Array(9).fill(null),
      turn: "X",
      winner: null,
      line: null,
      tally: { [players[0]]: 0, [players[1]]: 0 },
      game: 1,
    };
  },
  move(state, move, by) {
    const mark = markOf(state, by);
    assert(mark, "You are not playing this game");
    if (move.type === "rematch") {
      assert(state.winner, "Finish this game first");
      return { ...state, board: Array(9).fill(null), turn: "X", winner: null, line: null, game: state.game + 1 };
    }
    assert(!state.winner, "This game is over");
    assert(state.turn === mark, "It's not your turn");
    assert(Number.isInteger(move.cell) && move.cell >= 0 && move.cell < 9, "That square doesn't exist");
    assert(state.board[move.cell] === null, "That square is taken");
    const board = state.board.slice();
    board[move.cell] = mark;
    const { winner, line } = judge(board);
    const tally = { ...state.tally };
    if (winner && winner !== "draw") tally[by] = (tally[by] ?? 0) + 1;
    return { ...state, board, winner, line, tally, turn: mark === "X" ? "O" : "X" };
  },
  status: (s) => (s.winner ? "finished" : "active"),
  scores: (s) => s.tally,
};
