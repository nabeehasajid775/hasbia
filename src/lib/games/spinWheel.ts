import { WHEEL_DECKS, type WheelDeck } from "./content/spinWheel";
import { rng } from "./rng";
import { assert, zeroScores, type GameDef, type PlayerId } from "./types";

/** Take turns spinning; the wheel lands on a challenge or idea. Do it to score. */
export interface SpinWheelState {
  players: PlayerId[];
  deck: WheelDeck;
  segments: string[];
  turn: number; // index into players
  spin: { by: PlayerId; index: number; turns: number; spinNo: number } | null;
  spinNo: number;
  seed: number;
  done: Record<PlayerId, number>;
  log: { by: PlayerId; item: string; result: "done" | "skipped" }[];
  finished: boolean;
}
export type SpinWheelMove =
  | { type: "deck"; deck: WheelDeck }
  | { type: "spin" }
  | { type: "resolve"; result: "done" | "skipped" }
  | { type: "end" };

export const SEGMENTS = 8;

function segmentsFor(deck: WheelDeck, seed: number): string[] {
  const r = rng(seed);
  const pool = WHEEL_DECKS[deck].items.slice();
  const out: string[] = [];
  while (out.length < SEGMENTS && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}

export const spinWheel: GameDef<SpinWheelState, SpinWheelMove> = {
  key: "spin_wheel",
  name: "Spin the Wheel",
  tagline: "Spin for a challenge, a truth or your next plan.",
  emoji: "🎡",
  minPlayers: 1,
  maxPlayers: 12,
  setup(players, seed) {
    return {
      players,
      deck: "challenges",
      segments: segmentsFor("challenges", seed),
      turn: 0,
      spin: null,
      spinNo: 0,
      seed,
      done: zeroScores(players),
      log: [],
      finished: false,
    };
  },
  move(state, move, by) {
    assert(state.players.includes(by), "You are not playing this game");
    assert(!state.finished, "This game is over");
    switch (move.type) {
      case "deck":
        assert(!state.spin, "Finish this spin first");
        assert(move.deck in WHEEL_DECKS, "Unknown deck");
        return { ...state, deck: move.deck, segments: segmentsFor(move.deck, state.seed + state.spinNo + 1) };
      case "spin": {
        assert(!state.spin, "The wheel is already spinning");
        assert(state.players[state.turn] === by, "It's not your spin");
        const spinNo = state.spinNo + 1;
        const r = rng(state.seed * 31 + spinNo);
        return {
          ...state,
          spinNo,
          spin: { by, index: Math.floor(r() * state.segments.length), turns: 4 + Math.floor(r() * 3), spinNo },
        };
      }
      case "resolve": {
        assert(state.spin, "Spin first");
        const item = state.segments[state.spin.index];
        const done = { ...state.done };
        if (move.result === "done") done[state.spin.by] += 1;
        return {
          ...state,
          spin: null,
          done,
          log: [...state.log, { by: state.spin.by, item, result: move.result }],
          turn: (state.turn + 1) % state.players.length,
        };
      }
      case "end":
        return { ...state, finished: true, spin: null };
    }
  },
  status: (s) => (s.finished ? "finished" : "active"),
  scores: (s) => s.done,
};
