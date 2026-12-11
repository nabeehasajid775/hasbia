import { shuffle } from "./rng";
import { assert, zeroScores, type GameDef, type PlayerId } from "./types";

/**
 * Exquisite-corpse drawing. Head, body and legs are drawn in order by
 * different people (round-robin when fewer than 3). Each artist only sees a
 * thin strip at the bottom of the part above (`edges`). The full drawings are
 * private game_turns until the reveal.
 */
export type CreaturePart = "head" | "body" | "legs";
export const PARTS: CreaturePart[] = ["head", "body", "legs"];
export const EDGE_FRACTION = 0.12;

export interface CreatureLabState {
  players: PlayerId[];
  artists: Record<CreaturePart, PlayerId>;
  current: number; // index into PARTS; 3 = all drawn
  edges: Partial<Record<CreaturePart, string>>; // storage path or data URL of the bottom strip
  phase: "drawing" | "reveal" | "finished";
  name: string | null;
}
export type CreatureLabMove =
  | { type: "submit"; part: CreaturePart; edge: string }
  | { type: "name"; name: string }
  | { type: "finish" };

export const creatureLab: GameDef<CreatureLabState, CreatureLabMove> = {
  key: "creature_lab",
  name: "Creature Lab",
  tagline: "Draw a head, a body or legs. Meet your creature together.",
  emoji: "🐙",
  minPlayers: 2,
  maxPlayers: 12,
  setup(players, seed) {
    const order = shuffle(players, seed);
    return {
      players,
      artists: { head: order[0], body: order[1 % order.length], legs: order[2 % order.length] },
      current: 0,
      edges: {},
      phase: "drawing",
      name: null,
    };
  },
  move(state, move, by) {
    assert(state.players.includes(by), "You are not playing this game");
    switch (move.type) {
      case "submit": {
        assert(state.phase === "drawing", "All parts are drawn");
        const part = PARTS[state.current];
        assert(move.part === part, `It's time for the ${part}`);
        assert(state.artists[part] === by, `The ${part} is someone else's to draw`);
        assert(typeof move.edge === "string" && move.edge.length > 0, "Missing the edge strip");
        const current = state.current + 1;
        return {
          ...state,
          current,
          edges: { ...state.edges, [part]: move.edge },
          phase: current >= PARTS.length ? "reveal" : "drawing",
        };
      }
      case "name":
        assert(state.phase !== "drawing", "Name it once it's born");
        assert(move.name.trim().length > 0 && move.name.length <= 40, "Names are 1 to 40 characters");
        return { ...state, name: move.name.trim() };
      case "finish":
        assert(state.phase === "reveal", "Finish drawing first");
        return { ...state, phase: "finished" };
    }
  },
  status: (s) => (s.phase === "finished" ? "finished" : "active"),
  scores: (s) => zeroScores(s.players),
};
