import { assert, zeroScores, type GameDef, type PlayerId } from "./types";

/**
 * One person draws, everyone else guesses. The drawer's word is stored in a
 * private game_turn (kind "secret"); guesses are checked by the database
 * function game_check_guess, so the word never reaches the guessers early.
 */
export interface DrawGuessState {
  players: PlayerId[];
  round: number;
  rounds: number;
  phase: "choosing" | "drawing" | "reveal" | "finished";
  drawer: PlayerId;
  wordLength: number[] | null; // letters per word, e.g. [3, 5] for "ice cream"
  deadline: number | null;
  correct: PlayerId[]; // in the order they guessed
  word: string | null; // only set at reveal
  scores: Record<PlayerId, number>;
}
export type DrawGuessMove =
  | { type: "chosen"; wordLength: number[] }
  | { type: "correct" } // sent by a guesser after game_check_guess returned true
  | { type: "reveal"; word: string }
  | { type: "next" };

export const DRAW_SECONDS = 80;
const GUESS_POINTS = [3, 2, 1];

export const drawGuess: GameDef<DrawGuessState, DrawGuessMove> = {
  key: "draw_guess",
  name: "Draw & Guess",
  tagline: "One draws, everyone guesses. Be quick!",
  emoji: "🎨",
  minPlayers: 2,
  maxPlayers: 12,
  setup(players) {
    const rounds = Math.min(players.length * 2, 10);
    return {
      players,
      round: 0,
      rounds,
      phase: "choosing",
      drawer: players[0],
      wordLength: null,
      deadline: null,
      correct: [],
      word: null,
      scores: zeroScores(players),
    };
  },
  move(state, move, by, now) {
    assert(state.players.includes(by), "You are not playing this game");
    switch (move.type) {
      case "chosen":
        assert(state.phase === "choosing", "A word is already chosen");
        assert(by === state.drawer, "Only the drawer chooses the word");
        assert(move.wordLength.length > 0 && move.wordLength.every((n) => n > 0 && n < 30), "Bad word length");
        return { ...state, phase: "drawing", wordLength: move.wordLength, deadline: now + DRAW_SECONDS * 1000 };
      case "correct": {
        assert(state.phase === "drawing", "Not guessing right now");
        assert(by !== state.drawer, "The drawer can't guess");
        if (state.correct.includes(by)) return state;
        const place = state.correct.length;
        const scores = { ...state.scores };
        scores[by] += GUESS_POINTS[place] ?? 1;
        scores[state.drawer] += 1;
        return { ...state, correct: [...state.correct, by], scores };
      }
      case "reveal": {
        assert(state.phase === "drawing", "Nothing to reveal");
        const everyone = state.correct.length >= state.players.length - 1;
        const timeUp = state.deadline !== null && now >= state.deadline;
        assert(everyone || timeUp || by === state.drawer, "Wait for the timer or for everyone to guess");
        return { ...state, phase: "reveal", word: move.word };
      }
      case "next": {
        assert(state.phase === "reveal", "Reveal the word first");
        const round = state.round + 1;
        if (round >= state.rounds) return { ...state, phase: "finished" };
        return {
          ...state,
          round,
          phase: "choosing",
          drawer: state.players[round % state.players.length],
          wordLength: null,
          deadline: null,
          correct: [],
          word: null,
        };
      }
    }
  },
  status: (s) => (s.phase === "finished" ? "finished" : "active"),
  scores: (s) => s.scores,
};

export function wordShape(word: string): number[] {
  return word.trim().split(/\s+/).map((w) => w.length);
}
