import { EMOJI_PUZZLES } from "./content/emoji";
import { shuffle } from "./rng";
import { assert, normalise, zeroScores, type GameDef, type PlayerId } from "./types";

/** Everyone races to decode the emoji. First right answer scores most. */
export interface EmojiGuessState {
  players: PlayerId[];
  puzzleIds: number[];
  round: number;
  phase: "guessing" | "reveal" | "finished";
  solved: PlayerId[];
  hints: number; // 0 none, 1 category, 2 first letter
  scores: Record<PlayerId, number>;
}
export type EmojiGuessMove =
  | { type: "guess"; text: string }
  | { type: "hint" }
  | { type: "reveal" }
  | { type: "next" };

export const PUZZLES = 10;
const POINTS = [3, 2, 1];

export function puzzleFor(state: EmojiGuessState) {
  return EMOJI_PUZZLES[state.puzzleIds[state.round]];
}

export function isCorrect(puzzleIndex: number, text: string): boolean {
  const p = EMOJI_PUZZLES[puzzleIndex];
  const guess = normalise(text);
  if (!guess) return false;
  return [p.answer, ...(p.also ?? [])].some((a) => {
    const target = normalise(a);
    return guess === target || guess === normalise(a.replace(/^the\s+/i, ""));
  });
}

export const emojiGuess: GameDef<EmojiGuessState, EmojiGuessMove> = {
  key: "emoji_guess",
  name: "Emoji Guessing",
  tagline: "Films, songs, food and phrases, told only in emoji.",
  emoji: "🧩",
  minPlayers: 1,
  maxPlayers: 12,
  setup(players, seed) {
    return {
      players,
      puzzleIds: shuffle(
        EMOJI_PUZZLES.map((_, i) => i),
        seed,
      ).slice(0, PUZZLES),
      round: 0,
      phase: "guessing",
      solved: [],
      hints: 0,
      scores: zeroScores(players),
    };
  },
  move(state, move, by) {
    assert(state.players.includes(by), "You are not playing this game");
    switch (move.type) {
      case "guess": {
        assert(state.phase === "guessing", "Not guessing right now");
        assert(!state.solved.includes(by), "You already got it");
        assert(isCorrect(state.puzzleIds[state.round], move.text), "Not quite");
        const scores = { ...state.scores };
        scores[by] += Math.max(1, (POINTS[state.solved.length] ?? 1) - (state.hints > 1 ? 1 : 0));
        const solved = [...state.solved, by];
        return { ...state, solved, scores, phase: solved.length === state.players.length ? "reveal" : "guessing" };
      }
      case "hint":
        assert(state.phase === "guessing", "Not guessing right now");
        return { ...state, hints: Math.min(2, state.hints + 1) };
      case "reveal":
        assert(state.phase === "guessing", "Already revealed");
        return { ...state, phase: "reveal" };
      case "next": {
        assert(state.phase === "reveal", "Reveal first");
        const round = state.round + 1;
        if (round >= state.puzzleIds.length) return { ...state, phase: "finished" };
        return { ...state, round, phase: "guessing", solved: [], hints: 0 };
      }
    }
  },
  status: (s) => (s.phase === "finished" ? "finished" : "active"),
  scores: (s) => s.scores,
};
