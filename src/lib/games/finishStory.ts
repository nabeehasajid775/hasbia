import { STORY_STARTERS } from "./content/storyStarters";
import { assert, zeroScores, type GameDef, type PlayerId } from "./types";

/** Take turns adding a sentence. Read the whole story together at the end. */
export interface FinishStoryState {
  players: PlayerId[];
  opening: string;
  lines: { by: PlayerId; text: string }[];
  turn: number; // index into players
  maxLines: number;
  title: string | null;
  finished: boolean;
}
export type FinishStoryMove =
  | { type: "line"; text: string }
  | { type: "pass" }
  | { type: "title"; title: string }
  | { type: "end" };

export const MAX_LINE = 200;

export const finishStory: GameDef<FinishStoryState, FinishStoryMove> = {
  key: "finish_story",
  name: "Finish the Story",
  tagline: "One sentence each. See where it goes.",
  emoji: "📖",
  minPlayers: 2,
  maxPlayers: 12,
  setup(players, seed) {
    return {
      players,
      opening: STORY_STARTERS[seed % STORY_STARTERS.length],
      lines: [],
      turn: 0,
      maxLines: Math.min(players.length * 4, 24),
      title: null,
      finished: false,
    };
  },
  move(state, move, by) {
    assert(state.players.includes(by), "You are not playing this game");
    switch (move.type) {
      case "line": {
        assert(!state.finished, "The story is finished");
        assert(state.players[state.turn] === by, "It's not your turn");
        const text = move.text.trim().replace(/\s+/g, " ");
        assert(text.length >= 2 && text.length <= MAX_LINE, `Write 2 to ${MAX_LINE} characters`);
        const lines = [...state.lines, { by, text }];
        return {
          ...state,
          lines,
          turn: (state.turn + 1) % state.players.length,
          finished: lines.length >= state.maxLines,
        };
      }
      case "pass":
        assert(!state.finished, "The story is finished");
        assert(state.players[state.turn] === by, "It's not your turn");
        return { ...state, turn: (state.turn + 1) % state.players.length };
      case "title":
        assert(move.title.trim().length > 0 && move.title.length <= 60, "Titles are 1 to 60 characters");
        return { ...state, title: move.title.trim() };
      case "end":
        assert(state.lines.length > 0, "Write at least one line first");
        return { ...state, finished: true };
    }
  },
  status: (s) => (s.finished ? "finished" : "active"),
  scores: (s) => {
    const out = zeroScores(s.players);
    for (const l of s.lines) out[l.by] += 1;
    return out;
  },
};
