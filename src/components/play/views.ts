import type { ComponentType } from "react";
import { CreatureLabView } from "./games/CreatureLab";
import { DrawGuessView } from "./games/DrawGuess";
import { EmojiGuessView } from "./games/EmojiGuess";
import { FinishStoryView } from "./games/FinishStory";
import { KnowMeView } from "./games/KnowMe";
import { QuickQuizView } from "./games/QuickQuiz";
import { SpinWheelView } from "./games/SpinWheel";
import { TicTacToeView } from "./games/TicTacToe";
import { WordAssociationView } from "./games/WordAssociation";
import { WouldYouRatherView } from "./games/WouldYouRather";

/** Screen for each game key. A game shows on the shelf only once it has a screen here. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAME_VIEWS: Record<string, ComponentType<any>> = {
  draw_guess: DrawGuessView,
  would_you_rather: WouldYouRatherView,
  creature_lab: CreatureLabView,
  quick_quiz: QuickQuizView,
  spin_wheel: SpinWheelView,
  know_me: KnowMeView,
  tic_tac_toe: TicTacToeView,
  emoji_guess: EmojiGuessView,
  word_association: WordAssociationView,
  finish_story: FinishStoryView,
};
