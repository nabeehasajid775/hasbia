import { creatureLab } from "./creatureLab";
import { drawGuess } from "./drawGuess";
import { emojiGuess } from "./emojiGuess";
import { finishStory } from "./finishStory";
import { knowMe } from "./knowMe";
import { quickQuiz } from "./quickQuiz";
import { spinWheel } from "./spinWheel";
import { ticTacToe } from "./tictactoe";
import type { GameDef } from "./types";
import { wordAssociation } from "./wordAssociation";
import { wouldYouRather } from "./wouldYouRather";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameDef<any, any>;

/** Shelf order in the Playground. */
export const GAMES: AnyGame[] = [
  drawGuess,
  wouldYouRather,
  creatureLab,
  quickQuiz,
  spinWheel,
  knowMe,
  ticTacToe,
  emojiGuess,
  wordAssociation,
  finishStory,
];

export function getGame(key: string): AnyGame | undefined {
  return GAMES.find((g) => g.key === key);
}
