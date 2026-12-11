import { assert, normalise, zeroScores, type GameDef, type PlayerId } from "./types";

/**
 * Take turns adding one word linked to the last. No repeats. Run out of time
 * and you lose a heart; lose all three and you're out. Last one standing wins.
 */
export interface WordAssociationState {
  players: PlayerId[];
  chain: { word: string; by: PlayerId }[];
  turn: PlayerId;
  deadline: number;
  lives: Record<PlayerId, number>;
  words: Record<PlayerId, number>;
  winner: PlayerId | null;
  finished: boolean;
}
export type WordAssociationMove = { type: "word"; text: string } | { type: "timeout" } | { type: "start"; first: string };

export const TURN_SECONDS = 15;
export const LIVES = 3;
export const STARTERS = ["sunshine", "ocean", "pizza", "music", "winter", "dream", "coffee", "garden", "rocket", "friend"];

function nextAlive(state: WordAssociationState, from: PlayerId, lives: Record<PlayerId, number>): PlayerId {
  const i = state.players.indexOf(from);
  for (let k = 1; k <= state.players.length; k++) {
    const p = state.players[(i + k) % state.players.length];
    if (lives[p] > 0) return p;
  }
  return from;
}

export const wordAssociation: GameDef<WordAssociationState, WordAssociationMove> = {
  key: "word_association",
  name: "Word Association",
  tagline: "One word each, linked to the last. Fifteen seconds. No repeats.",
  emoji: "🔗",
  minPlayers: 2,
  maxPlayers: 12,
  setup(players, seed) {
    return {
      players,
      chain: [{ word: STARTERS[seed % STARTERS.length], by: "" }],
      turn: players[0],
      deadline: 0, // set by "start"
      lives: Object.fromEntries(players.map((p) => [p, LIVES])),
      words: zeroScores(players),
      winner: null,
      finished: false,
    };
  },
  move(state, move, by, now) {
    assert(state.players.includes(by), "You are not playing this game");
    assert(!state.finished, "This game is over");
    switch (move.type) {
      case "start":
        assert(state.deadline === 0, "Already started");
        return { ...state, deadline: now + TURN_SECONDS * 1000 };
      case "word": {
        assert(state.deadline > 0, "Start the game first");
        assert(by === state.turn, "It's not your turn");
        assert(now <= state.deadline, "Too slow! Time ran out");
        const word = move.text.trim().toLowerCase();
        assert(/^[\p{L}'-]{2,24}$/u.test(word), "One word, letters only");
        assert(!state.chain.some((c) => normalise(c.word) === normalise(word)), "That word was already used");
        return {
          ...state,
          chain: [...state.chain, { word, by }],
          words: { ...state.words, [by]: state.words[by] + 1 },
          turn: nextAlive(state, by, state.lives),
          deadline: now + TURN_SECONDS * 1000,
        };
      }
      case "timeout": {
        assert(state.deadline > 0 && now > state.deadline, "There's still time");
        const lives = { ...state.lives, [state.turn]: state.lives[state.turn] - 1 };
        const alive = state.players.filter((p) => lives[p] > 0);
        if (alive.length <= 1) {
          return { ...state, lives, winner: alive[0] ?? null, finished: true };
        }
        return { ...state, lives, turn: nextAlive(state, state.turn, lives), deadline: now + TURN_SECONDS * 1000 };
      }
    }
  },
  status: (s) => (s.finished ? "finished" : "active"),
  scores: (s) => s.words,
};
