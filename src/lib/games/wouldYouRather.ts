import { WOULD_YOU_RATHER } from "./content/wouldYouRather";
import { shuffle } from "./rng";
import { assert, zeroScores, type GameDef, type PlayerId } from "./types";

/**
 * Everyone picks A or B in secret (private game_turns), then all picks are
 * revealed together. Matching the majority earns a "in sync" point.
 */
export interface WouldYouRatherState {
  players: PlayerId[];
  prompts: [string, string][];
  round: number;
  phase: "answering" | "reveal" | "finished";
  answered: PlayerId[];
  revealed: Record<PlayerId, "A" | "B"> | null;
  history: { prompt: [string, string]; picks: Record<PlayerId, "A" | "B"> }[];
  syncPoints: Record<PlayerId, number>;
}
export type WouldYouRatherMove =
  | { type: "answered" } // the pick itself is stored privately
  | { type: "reveal"; picks: Record<PlayerId, "A" | "B"> }
  | { type: "next" };

export const ROUNDS = 8;

export const wouldYouRather: GameDef<WouldYouRatherState, WouldYouRatherMove> = {
  key: "would_you_rather",
  name: "Would You Rather",
  tagline: "Pick in secret, reveal together. Who's in sync?",
  emoji: "🤔",
  minPlayers: 2,
  maxPlayers: 12,
  setup(players, seed) {
    return {
      players,
      prompts: shuffle(WOULD_YOU_RATHER, seed).slice(0, ROUNDS),
      round: 0,
      phase: "answering",
      answered: [],
      revealed: null,
      history: [],
      syncPoints: zeroScores(players),
    };
  },
  move(state, move, by) {
    assert(state.players.includes(by), "You are not playing this game");
    switch (move.type) {
      case "answered":
        assert(state.phase === "answering", "Answers are closed for this round");
        if (state.answered.includes(by)) return state;
        return { ...state, answered: [...state.answered, by] };
      case "reveal": {
        assert(state.phase === "answering", "Already revealed");
        assert(state.answered.length === state.players.length, "Wait until everyone has picked");
        for (const p of state.players) assert(move.picks[p] === "A" || move.picks[p] === "B", "Missing a pick");
        const countA = state.players.filter((p) => move.picks[p] === "A").length;
        const countB = state.players.length - countA;
        const majority = countA === countB ? null : countA > countB ? "A" : "B";
        const syncPoints = { ...state.syncPoints };
        if (majority) for (const p of state.players) if (move.picks[p] === majority) syncPoints[p] += 1;
        const picks = Object.fromEntries(state.players.map((p) => [p, move.picks[p]]));
        return {
          ...state,
          phase: "reveal",
          revealed: picks,
          syncPoints,
          history: [...state.history, { prompt: state.prompts[state.round], picks }],
        };
      }
      case "next": {
        assert(state.phase === "reveal", "Reveal first");
        const round = state.round + 1;
        if (round >= state.prompts.length) return { ...state, phase: "finished" };
        return { ...state, round, phase: "answering", answered: [], revealed: null };
      }
    }
  },
  status: (s) => (s.phase === "finished" ? "finished" : "active"),
  scores: (s) => s.syncPoints,
};
