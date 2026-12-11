/**
 * Game engine contract.
 *
 * Every Playground game is a pure reducer: (state, move, player) -> new state.
 * The app stores `state` in game_sessions.state and saves each new state with
 * a version check (game_apply), so two people moving at once can't corrupt a
 * game. Hidden information (a secret word, answers before a reveal) is never
 * put in `state`; the app keeps it in private game_turns rows and passes it in
 * with the move that reveals it.
 */

export type PlayerId = string;

export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GameError";
  }
}

export type GameStatus = "active" | "finished";

export interface GameDef<S, M> {
  key: string;
  name: string;
  tagline: string;
  emoji: string;
  minPlayers: number;
  maxPlayers: number;
  /** Build the starting state. `seed` makes shuffles reproducible for everyone. */
  setup(players: PlayerId[], seed: number): S;
  /** Apply a move or throw GameError if it is not allowed. Must not mutate `state`. */
  move(state: S, move: M, by: PlayerId, now: number): S;
  status(state: S): GameStatus;
  scores(state: S): Record<PlayerId, number>;
}

export function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new GameError(message);
}

export function zeroScores(players: PlayerId[]): Record<PlayerId, number> {
  return Object.fromEntries(players.map((p) => [p, 0]));
}

export function normalise(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
