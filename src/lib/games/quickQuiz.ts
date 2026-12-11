import { QUIZ } from "./content/quiz";
import { shuffle } from "./rng";
import { assert, zeroScores, type GameDef, type PlayerId } from "./types";

/**
 * Multiplayer trivia. Everyone answers privately; when all have answered (or
 * time runs out) the answers are revealed and scored: 100 for a right answer
 * plus up to 50 for speed.
 */
export interface QuickQuizState {
  players: PlayerId[];
  questionIds: number[]; // indexes into QUIZ
  round: number;
  phase: "question" | "reveal" | "finished";
  startedAt: number;
  deadline: number;
  answerTimes: Record<PlayerId, number>; // ms taken
  revealed: Record<PlayerId, number | null> | null;
  scores: Record<PlayerId, number>;
}
export type QuickQuizMove =
  | { type: "begin" }
  | { type: "answered" }
  | { type: "reveal"; picks: Record<PlayerId, number | null> }
  | { type: "next" };

export const QUESTIONS = 8;
export const QUESTION_SECONDS = 20;

export function questionFor(state: QuickQuizState) {
  return QUIZ[state.questionIds[state.round]];
}

export function points(correct: boolean, ms: number | undefined): number {
  if (!correct) return 0;
  const t = Math.min(ms ?? QUESTION_SECONDS * 1000, QUESTION_SECONDS * 1000);
  return 100 + Math.round(50 * (1 - t / (QUESTION_SECONDS * 1000)));
}

export const quickQuiz: GameDef<QuickQuizState, QuickQuizMove> = {
  key: "quick_quiz",
  name: "Quick Quiz",
  tagline: "Eight questions, twenty seconds each. Fast and right wins.",
  emoji: "⚡",
  minPlayers: 1,
  maxPlayers: 12,
  setup(players, seed) {
    const ids = shuffle(
      QUIZ.map((_, i) => i),
      seed,
    ).slice(0, QUESTIONS);
    return {
      players,
      questionIds: ids,
      round: 0,
      phase: "question",
      startedAt: 0,
      deadline: 0,
      answerTimes: {},
      revealed: null,
      scores: zeroScores(players),
    };
  },
  move(state, move, by, now) {
    assert(state.players.includes(by), "You are not playing this game");
    const s = state;
    if (move.type !== "begin") assert(s.startedAt > 0, "The quiz hasn't started yet");
    switch (move.type) {
      case "begin":
        assert(s.startedAt === 0, "Already started");
        return { ...s, startedAt: now, deadline: now + QUESTION_SECONDS * 1000 };
      case "answered":
        assert(s.phase === "question", "Answers are closed");
        assert(now <= s.deadline, "Time's up");
        if (by in s.answerTimes) return s;
        return { ...s, answerTimes: { ...s.answerTimes, [by]: now - s.startedAt } };
      case "reveal": {
        assert(s.phase === "question", "Already revealed");
        const all = s.players.every((p) => p in s.answerTimes);
        assert(all || now >= s.deadline, "Wait until everyone answers or time runs out");
        const q = questionFor(s);
        const scores = { ...s.scores };
        const revealed: Record<PlayerId, number | null> = {};
        for (const p of s.players) {
          const pick = p in s.answerTimes ? (move.picks[p] ?? null) : null;
          revealed[p] = pick;
          scores[p] += points(pick === q.answer, s.answerTimes[p]);
        }
        return { ...s, phase: "reveal", revealed, scores };
      }
      case "next": {
        assert(s.phase === "reveal", "Reveal first");
        const round = s.round + 1;
        if (round >= s.questionIds.length) return { ...s, phase: "finished" };
        return { ...s, round, phase: "question", startedAt: now, deadline: now + QUESTION_SECONDS * 1000, answerTimes: {}, revealed: null };
      }
    }
  },
  status: (s) => (s.phase === "finished" ? "finished" : "active"),
  scores: (s) => s.scores,
};
