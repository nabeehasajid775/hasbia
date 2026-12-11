import { describe, expect, it } from "vitest";
import { EMOJI_PUZZLES } from "../content/emoji";
import { QUIZ } from "../content/quiz";
import { creatureLab } from "../creatureLab";
import { drawGuess, wordShape, DRAW_SECONDS } from "../drawGuess";
import { emojiGuess, isCorrect, puzzleFor } from "../emojiGuess";
import { finishStory } from "../finishStory";
import { knowMe } from "../knowMe";
import { points, questionFor, quickQuiz, QUESTION_SECONDS } from "../quickQuiz";
import { GAMES, getGame } from "../registry";
import { shuffle } from "../rng";
import { spinWheel } from "../spinWheel";
import { markOf, ticTacToe } from "../tictactoe";
import { GameError } from "../types";
import { wordAssociation, TURN_SECONDS, LIVES } from "../wordAssociation";
import { wouldYouRather } from "../wouldYouRather";

const A = "ayla", B = "bo", C = "cy";
const T0 = 1_800_000_000_000;

describe("registry", () => {
  it("has all ten games with unique keys", () => {
    expect(GAMES).toHaveLength(10);
    expect(new Set(GAMES.map((g) => g.key)).size).toBe(10);
    expect(getGame("draw_guess")?.name).toBe("Draw & Guess");
  });
  it("every game sets up for its minimum player count and starts active", () => {
    for (const g of GAMES) {
      const players = [A, B, C].slice(0, Math.max(g.minPlayers, 2)).slice(0, g.maxPlayers);
      const s = g.setup(players, 42);
      expect(g.status(s)).toBe("active");
      expect(Object.keys(g.scores(s)).sort()).toEqual(players.slice().sort());
    }
  });
  it("seeded shuffles are the same for everyone", () => {
    expect(shuffle([1, 2, 3, 4, 5, 6], 7)).toEqual(shuffle([1, 2, 3, 4, 5, 6], 7));
    expect(shuffle([1, 2, 3, 4, 5, 6], 7)).not.toEqual(shuffle([1, 2, 3, 4, 5, 6], 8));
  });
});

describe("Tic-Tac-Toe", () => {
  it("plays to a win and counts it", () => {
    let s = ticTacToe.setup([A, B], 1);
    expect(markOf(s, A)).toBe("X");
    for (const [by, cell] of [[A, 0], [B, 3], [A, 1], [B, 4], [A, 2]] as const) s = ticTacToe.move(s, { type: "place", cell }, by, T0);
    expect(s.winner).toBe("X");
    expect(s.line).toEqual([0, 1, 2]);
    expect(s.tally[A]).toBe(1);
    expect(ticTacToe.status(s)).toBe("finished");
  });
  it("rejects out-of-turn, taken squares and outsiders", () => {
    const s = ticTacToe.setup([A, B], 1);
    expect(() => ticTacToe.move(s, { type: "place", cell: 0 }, B, T0)).toThrow(GameError);
    const s2 = ticTacToe.move(s, { type: "place", cell: 4 }, A, T0);
    expect(() => ticTacToe.move(s2, { type: "place", cell: 4 }, B, T0)).toThrow("taken");
    expect(() => ticTacToe.move(s2, { type: "place", cell: 9 }, B, T0)).toThrow();
    expect(() => ticTacToe.move(s2, { type: "place", cell: 1 }, C, T0)).toThrow("not playing");
  });
  it("detects a draw and swaps sides on rematch", () => {
    let s = ticTacToe.setup([A, B], 1);
    // X O X / X O O / O X X
    for (const [by, cell] of [[A, 0], [B, 1], [A, 2], [B, 4], [A, 3], [B, 5], [A, 7], [B, 6], [A, 8]] as const)
      s = ticTacToe.move(s, { type: "place", cell }, by, T0);
    expect(s.winner).toBe("draw");
    s = ticTacToe.move(s, { type: "rematch" }, B, T0);
    expect(markOf(s, B)).toBe("X");
    expect(s.board.every((c) => c === null)).toBe(true);
    expect(() => ticTacToe.move(s, { type: "rematch" }, A, T0)).toThrow("Finish");
  });
});

describe("Would You Rather", () => {
  it("waits for everyone, reveals, and scores the majority", () => {
    let s = wouldYouRather.setup([A, B, C], 3);
    s = wouldYouRather.move(s, { type: "answered" }, A, T0);
    s = wouldYouRather.move(s, { type: "answered" }, B, T0);
    expect(() => wouldYouRather.move(s, { type: "reveal", picks: { [A]: "A", [B]: "A" } }, A, T0)).toThrow("everyone");
    s = wouldYouRather.move(s, { type: "answered" }, C, T0);
    s = wouldYouRather.move(s, { type: "reveal", picks: { [A]: "A", [B]: "A", [C]: "B" } }, C, T0);
    expect(s.syncPoints).toEqual({ [A]: 1, [B]: 1, [C]: 0 });
    expect(s.history).toHaveLength(1);
    s = wouldYouRather.move(s, { type: "next" }, A, T0);
    expect(s.round).toBe(1);
    expect(s.answered).toEqual([]);
  });
  it("finishes after the last prompt", () => {
    let s = wouldYouRather.setup([A, B], 3);
    for (let r = 0; r < s.prompts.length; r++) {
      s = wouldYouRather.move(s, { type: "answered" }, A, T0);
      s = wouldYouRather.move(s, { type: "answered" }, B, T0);
      s = wouldYouRather.move(s, { type: "reveal", picks: { [A]: "A", [B]: "B" } }, A, T0);
      s = wouldYouRather.move(s, { type: "next" }, A, T0);
    }
    expect(wouldYouRather.status(s)).toBe("finished");
    expect(s.syncPoints).toEqual({ [A]: 0, [B]: 0 }); // a tie has no majority
  });
});

describe("Spin the Wheel", () => {
  it("spins deterministically, resolves, and passes the turn", () => {
    let s = spinWheel.setup([A, B], 5);
    expect(() => spinWheel.move(s, { type: "spin" }, B, T0)).toThrow("not your spin");
    s = spinWheel.move(s, { type: "spin" }, A, T0);
    const again = spinWheel.move(spinWheel.setup([A, B], 5), { type: "spin" }, A, T0);
    expect(s.spin).toEqual(again.spin);
    expect(() => spinWheel.move(s, { type: "spin" }, A, T0)).toThrow("already spinning");
    s = spinWheel.move(s, { type: "resolve", result: "done" }, B, T0);
    expect(s.done[A]).toBe(1);
    expect(s.players[s.turn]).toBe(B);
    s = spinWheel.move(s, { type: "deck", deck: "truths" }, B, T0);
    expect(s.segments).toHaveLength(8);
    s = spinWheel.move(s, { type: "end" }, A, T0);
    expect(spinWheel.status(s)).toBe("finished");
  });
});

describe("Draw & Guess", () => {
  it("runs a round: choose, guess in order, reveal, rotate drawer", () => {
    let s = drawGuess.setup([A, B, C], 1);
    expect(s.drawer).toBe(A);
    expect(() => drawGuess.move(s, { type: "chosen", wordLength: [5] }, B, T0)).toThrow("drawer");
    s = drawGuess.move(s, { type: "chosen", wordLength: wordShape("ice cream") }, A, T0);
    expect(s.wordLength).toEqual([3, 5]);
    expect(() => drawGuess.move(s, { type: "correct" }, A, T0)).toThrow("drawer can't");
    s = drawGuess.move(s, { type: "correct" }, C, T0 + 1000);
    s = drawGuess.move(s, { type: "correct" }, C, T0 + 2000); // duplicate ignored
    expect(() => drawGuess.move(s, { type: "reveal", word: "ice cream" }, B, T0 + 3000)).toThrow("Wait");
    s = drawGuess.move(s, { type: "correct" }, B, T0 + 4000);
    expect(s.scores).toEqual({ [A]: 2, [B]: 2, [C]: 3 });
    s = drawGuess.move(s, { type: "reveal", word: "ice cream" }, B, T0 + 5000);
    s = drawGuess.move(s, { type: "next" }, A, T0 + 6000);
    expect(s.drawer).toBe(B);
    expect(s.phase).toBe("choosing");
  });
  it("allows a reveal after the timer and ends after all rounds", () => {
    let s = drawGuess.setup([A, B], 1);
    for (let r = 0; r < s.rounds; r++) {
      s = drawGuess.move(s, { type: "chosen", wordLength: [4] }, s.drawer, T0);
      s = drawGuess.move(s, { type: "reveal", word: "kite" }, s.players.find((p) => p !== s.drawer)!, T0 + DRAW_SECONDS * 1000 + 1);
      s = drawGuess.move(s, { type: "next" }, A, T0);
    }
    expect(drawGuess.status(s)).toBe("finished");
  });
});

describe("Creature Lab", () => {
  it("draws head, body, legs in order by the assigned artists, then reveals", () => {
    let s = creatureLab.setup([A, B, C], 9);
    expect(new Set(Object.values(s.artists)).size).toBe(3);
    const wrong = [A, B, C].find((p) => p !== s.artists.head)!;
    expect(() => creatureLab.move(s, { type: "submit", part: "head", edge: "x" }, wrong, T0)).toThrow("someone else");
    expect(() => creatureLab.move(s, { type: "submit", part: "body", edge: "x" }, s.artists.body, T0)).toThrow("time for the head");
    s = creatureLab.move(s, { type: "submit", part: "head", edge: "edge-head" }, s.artists.head, T0);
    s = creatureLab.move(s, { type: "submit", part: "body", edge: "edge-body" }, s.artists.body, T0);
    expect(() => creatureLab.move(s, { type: "name", name: "Blob" }, A, T0)).toThrow("born");
    s = creatureLab.move(s, { type: "submit", part: "legs", edge: "edge-legs" }, s.artists.legs, T0);
    expect(s.phase).toBe("reveal");
    s = creatureLab.move(s, { type: "name", name: "  Sir Wiggles " }, B, T0);
    expect(s.name).toBe("Sir Wiggles");
    s = creatureLab.move(s, { type: "finish" }, C, T0);
    expect(creatureLab.status(s)).toBe("finished");
  });
  it("works with two people (one draws twice)", () => {
    const s = creatureLab.setup([A, B], 4);
    expect(s.artists.head).toBe(s.artists.legs);
    expect(s.artists.body).not.toBe(s.artists.head);
  });
});

describe("Quick Quiz", () => {
  it("scores right answers with a speed bonus", () => {
    expect(points(true, 0)).toBe(150);
    expect(points(true, QUESTION_SECONDS * 1000)).toBe(100);
    expect(points(false, 0)).toBe(0);
    let s = quickQuiz.setup([A, B], 11);
    expect(() => quickQuiz.move(s, { type: "answered" }, A, T0)).toThrow("hasn't started");
    s = quickQuiz.move(s, { type: "begin" }, A, T0);
    const right = questionFor(s).answer;
    s = quickQuiz.move(s, { type: "answered" }, A, T0 + 2000);
    expect(() => quickQuiz.move(s, { type: "reveal", picks: {} }, A, T0 + 3000)).toThrow("Wait");
    s = quickQuiz.move(s, { type: "answered" }, B, T0 + 10000);
    s = quickQuiz.move(s, { type: "reveal", picks: { [A]: right, [B]: (right + 1) % 4 } }, B, T0 + 10001);
    expect(s.scores[A]).toBe(145);
    expect(s.scores[B]).toBe(0);
  });
  it("lets a reveal happen after the deadline and ignores picks from non-answerers", () => {
    let s = quickQuiz.move(quickQuiz.setup([A, B], 11), { type: "begin" }, A, T0);
    s = quickQuiz.move(s, { type: "answered" }, A, T0 + 1000);
    expect(() => quickQuiz.move(s, { type: "answered" }, B, T0 + QUESTION_SECONDS * 1000 + 1)).toThrow("Time");
    const right = questionFor(s).answer;
    s = quickQuiz.move(s, { type: "reveal", picks: { [A]: right, [B]: right } }, B, T0 + QUESTION_SECONDS * 1000 + 1);
    expect(s.scores[B]).toBe(0);
    expect(s.revealed?.[B]).toBeNull();
    for (let i = 1; i < s.questionIds.length; i++) {
      s = quickQuiz.move(s, { type: "next" }, A, T0);
      s = quickQuiz.move(s, { type: "reveal", picks: {} }, A, T0 + QUESTION_SECONDS * 1000 + 1);
    }
    s = quickQuiz.move(s, { type: "next" }, A, T0);
    expect(quickQuiz.status(s)).toBe("finished");
  });
  it("question bank is well formed", () => {
    for (const q of QUIZ) expect(q.options[q.answer]).toBeTruthy();
  });
});

describe("How Well Do You Know Me", () => {
  it("only the subject judges, and judged guessers score", () => {
    let s = knowMe.setup([A, B, C], 2);
    expect(s.subject).toBe(A);
    for (const p of [A, B, C]) s = knowMe.move(s, { type: "answered" }, p, T0);
    s = knowMe.move(s, { type: "reveal", answers: { [A]: "pizza", [B]: "Pizza!", [C]: "sushi" } }, B, T0);
    expect(() => knowMe.move(s, { type: "judge", correct: [B] }, B, T0)).toThrow("spotlight");
    s = knowMe.move(s, { type: "judge", correct: [B, B, A] }, A, T0);
    expect(s.scores).toEqual({ [A]: 1, [B]: 1, [C]: 0 });
    s = knowMe.move(s, { type: "next" }, C, T0);
    expect(s.subject).toBe(B);
  });
});

describe("Emoji Guessing", () => {
  it("accepts answers loosely, scores by order, and auto-reveals when all solve", () => {
    const i = EMOJI_PUZZLES.findIndex((p) => p.answer === "The Lion King");
    expect(isCorrect(i, "lion king")).toBe(true);
    expect(isCorrect(i, "The Lion-King!")).toBe(true);
    expect(isCorrect(i, "lion")).toBe(false);
    let s = emojiGuess.setup([A, B], 6);
    const answer = puzzleFor(s).answer;
    expect(() => emojiGuess.move(s, { type: "guess", text: "definitely wrong" }, A, T0)).toThrow("Not quite");
    s = emojiGuess.move(s, { type: "guess", text: answer }, B, T0);
    expect(() => emojiGuess.move(s, { type: "guess", text: answer }, B, T0)).toThrow("already");
    s = emojiGuess.move(s, { type: "guess", text: answer.toUpperCase() }, A, T0);
    expect(s.scores).toEqual({ [A]: 2, [B]: 3 });
    expect(s.phase).toBe("reveal");
  });
});

describe("Word Association", () => {
  it("rejects repeats and non-words, and passes the turn", () => {
    let s = wordAssociation.setup([A, B], 0);
    s = wordAssociation.move(s, { type: "start", first: "" }, A, T0);
    const first = s.chain[0].word;
    expect(() => wordAssociation.move(s, { type: "word", text: first }, A, T0 + 1)).toThrow("already");
    expect(() => wordAssociation.move(s, { type: "word", text: "two words" }, A, T0 + 1)).toThrow("One word");
    expect(() => wordAssociation.move(s, { type: "word", text: "beach" }, B, T0 + 1)).toThrow("not your turn");
    s = wordAssociation.move(s, { type: "word", text: "Beach" }, A, T0 + 1000);
    expect(s.turn).toBe(B);
    expect(() => wordAssociation.move(s, { type: "word", text: "BEACH" }, B, T0 + 2000)).toThrow("already");
  });
  it("timeouts cost hearts and the last one standing wins", () => {
    let s = wordAssociation.move(wordAssociation.setup([A, B], 0), { type: "start", first: "" }, A, T0);
    let t = T0;
    expect(() => wordAssociation.move(s, { type: "timeout" }, B, t + 1000)).toThrow("still time");
    for (let k = 0; k < LIVES; k++) {
      t += TURN_SECONDS * 1000 + 1;
      expect(s.turn).toBe(A);
      s = wordAssociation.move(s, { type: "timeout" }, B, t);
      if (s.finished) break;
      s = wordAssociation.move(s, { type: "word", text: `word${"abc"[k]}`.replace(/\d/g, "") + "x".repeat(k + 1) }, B, t + 10);
      t += 10;
    }
    expect(s.finished).toBe(true);
    expect(s.winner).toBe(B);
  });
});

describe("Finish the Story", () => {
  it("takes turns, enforces length, and ends at the line limit", () => {
    let s = finishStory.setup([A, B], 3);
    expect(() => finishStory.move(s, { type: "line", text: "Hi there" }, B, T0)).toThrow("not your turn");
    expect(() => finishStory.move(s, { type: "line", text: "x".repeat(201) }, A, T0)).toThrow();
    s = finishStory.move(s, { type: "pass" }, A, T0);
    while (!s.finished) s = finishStory.move(s, { type: "line", text: "And then something happened." }, s.players[s.turn], T0);
    expect(s.lines).toHaveLength(s.maxLines);
    expect(finishStory.scores(s)).toEqual({ [A]: s.maxLines / 2, [B]: s.maxLines / 2 });
    s = finishStory.move(s, { type: "title", title: "The Night Train" }, A, T0);
    expect(s.title).toBe("The Night Train");
    expect(() => finishStory.move(s, { type: "line", text: "more" }, s.players[s.turn], T0)).toThrow("finished");
  });
});

describe("reducers are pure", () => {
  it("never mutate the previous state", () => {
    const s = ticTacToe.setup([A, B], 1);
    const frozen = JSON.stringify(s);
    ticTacToe.move(s, { type: "place", cell: 0 }, A, T0);
    expect(JSON.stringify(s)).toBe(frozen);
    const w = wordAssociation.move(wordAssociation.setup([A, B], 0), { type: "start", first: "" }, A, T0);
    const wf = JSON.stringify(w);
    wordAssociation.move(w, { type: "word", text: "beach" }, A, T0 + 1);
    expect(JSON.stringify(w)).toBe(wf);
  });
});
