import { KNOW_ME_PROMPTS } from "./content/knowMe";
import { shuffle } from "./rng";
import { assert, zeroScores, type GameDef, type PlayerId } from "./types";

/**
 * Each round one person is "it". They answer a question about themselves,
 * everyone else guesses, all answers stay private until the reveal, and then
 * the person who is "it" decides which guesses count.
 */
export interface KnowMeState {
  players: PlayerId[];
  prompts: string[];
  round: number;
  rounds: number;
  subject: PlayerId;
  phase: "answering" | "judging" | "scored" | "finished";
  answered: PlayerId[];
  revealed: Record<PlayerId, string> | null;
  judged: PlayerId[] | null;
  scores: Record<PlayerId, number>;
}
export type KnowMeMove =
  | { type: "answered" }
  | { type: "reveal"; answers: Record<PlayerId, string> }
  | { type: "judge"; correct: PlayerId[] }
  | { type: "next" };

export const knowMe: GameDef<KnowMeState, KnowMeMove> = {
  key: "know_me",
  name: "How Well Do You Know Me?",
  tagline: "Answer about yourself. Can they guess it?",
  emoji: "💭",
  minPlayers: 2,
  maxPlayers: 12,
  setup(players, seed) {
    const rounds = Math.min(players.length * 3, 12);
    return {
      players,
      prompts: shuffle(KNOW_ME_PROMPTS, seed).slice(0, rounds),
      round: 0,
      rounds,
      subject: players[0],
      phase: "answering",
      answered: [],
      revealed: null,
      judged: null,
      scores: zeroScores(players),
    };
  },
  move(state, move, by) {
    assert(state.players.includes(by), "You are not playing this game");
    switch (move.type) {
      case "answered":
        assert(state.phase === "answering", "Answers are closed");
        if (state.answered.includes(by)) return state;
        return { ...state, answered: [...state.answered, by] };
      case "reveal":
        assert(state.phase === "answering", "Already revealed");
        assert(state.answered.length === state.players.length, "Wait for everyone's answer");
        for (const p of state.players) assert(typeof move.answers[p] === "string", "Missing an answer");
        return { ...state, phase: "judging", revealed: move.answers };
      case "judge": {
        assert(state.phase === "judging", "Nothing to judge");
        assert(by === state.subject, "Only the person in the spotlight decides");
        const valid = move.correct.filter((p) => p !== state.subject && state.players.includes(p));
        const unique = Array.from(new Set(valid));
        const scores = { ...state.scores };
        for (const p of unique) scores[p] += 1;
        // The subject earns a point if anyone knew them.
        if (unique.length > 0) scores[state.subject] += 1;
        return { ...state, phase: "scored", judged: unique, scores };
      }
      case "next": {
        assert(state.phase === "scored", "Judge the answers first");
        const round = state.round + 1;
        if (round >= state.rounds) return { ...state, phase: "finished" };
        return {
          ...state,
          round,
          subject: state.players[round % state.players.length],
          phase: "answering",
          answered: [],
          revealed: null,
          judged: null,
        };
      }
    }
  },
  status: (s) => (s.phase === "finished" ? "finished" : "active"),
  scores: (s) => s.scores,
};
