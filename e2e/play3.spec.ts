import { expect, test } from "@playwright/test";
import { EMOJI_PUZZLES } from "../src/lib/games/content/emoji";
import { pairInSpace, realErrors, startTogether } from "./helpers";
// Two screens acting at once is expected in games: the loser of a save gets a 400 "version_conflict" and retries.
const gameErrors = (e: string[]) => realErrors(e).filter((m) => !m.includes("status of 400"));

test("emoji guessing: wrong guesses, hints, give up, 10 puzzles", async ({ browser }) => {
  test.setTimeout(240_000);
  const { a, b, spaceId } = await pairInSpace(browser, ["Oli", "Pia"], "Emoji test");
  const [oli, pia] = [a.page, b.page];
  await startTogether(oli, pia, spaceId, "Emoji Guessing");
  for (let r = 0; r < 10; r++) {
    await expect(oli.getByText(new RegExp(`Puzzle ${r + 1} of 10`))).toBeVisible({ timeout: 10000 });
    const emoji = (await oli.getByTestId("emoji-puzzle").innerText()).trim();
    const puzzle = EMOJI_PUZZLES.find((p) => p.emoji === emoji)!;
    expect(puzzle).toBeTruthy();
    if (r === 0) {
      await pia.getByLabel("Your answer").fill("banana bread");
      await pia.getByRole("button", { name: "Guess" }).click();
      await expect(pia.getByText("Not quite. Try again!")).toBeVisible();
    }
    if (r === 1) {
      await pia.getByRole("button", { name: /Hint/ }).click();
      await expect(oli.getByText(new RegExp(`· ${puzzle.category}`))).toBeVisible({ timeout: 10000 });
    }
    await oli.getByLabel("Your answer").fill(puzzle.answer.toLowerCase());
    await oli.getByRole("button", { name: "Guess" }).click();
    await expect(oli.getByText("You got it! Waiting for the others…")).toBeVisible({ timeout: 10000 });
    if (r === 2) {
      await pia.getByRole("button", { name: "Give up & reveal" }).click();
    } else {
      await pia.getByLabel("Your answer").fill(puzzle.answer);
      await pia.getByRole("button", { name: "Guess" }).click();
    }
    for (const p of [oli, pia]) await expect(p.getByTestId("emoji-answer")).toContainText(puzzle.answer, { timeout: 10000 });
    await pia.getByRole("button", { name: r === 9 ? "See results" : "Next puzzle →" }).click();
  }
  await expect(pia.getByTestId("game-over")).toContainText("Oli wins!", { timeout: 10000 });
  expect(gameErrors(a.errors)).toEqual([]);
  expect(gameErrors(b.errors)).toEqual([]);
});

test("word association: turns, no repeats, timeouts cost hearts, last one standing", async ({ browser }) => {
  test.setTimeout(240_000);
  const { a, b, spaceId } = await pairInSpace(browser, ["Quin", "Rae"], "Words test");
  const [quin, rae] = [a.page, b.page];
  await startTogether(quin, rae, spaceId, "Word Association");
  await expect(quin.getByText("Your turn!")).toBeVisible({ timeout: 10000 });
  await quin.getByLabel("Your word").fill("alpha");
  await quin.getByRole("button", { name: "Go" }).click();
  await expect(rae.getByTestId("last-word")).toHaveText("alpha", { timeout: 10000 });
  await rae.getByLabel("Your word").fill("beta");
  await rae.getByRole("button", { name: "Go" }).click();
  await expect(quin.getByTestId("last-word")).toHaveText("beta", { timeout: 10000 });
  await quin.getByLabel("Your word").fill("Alpha");
  await quin.getByRole("button", { name: "Go" }).click();
  await expect(quin.getByRole("status")).toContainText("already used");
  // Quin runs out of time three times; Rae keeps answering.
  for (const [i, w] of ["gamma", "delta"].entries()) {
    await expect(rae.getByText("Your turn!")).toBeVisible({ timeout: 25000 });
    await expect(rae.getByTestId("lives").getByLabel(`${2 - i} hearts`)).toBeVisible();
    await rae.getByLabel("Your word").fill(w);
    await rae.getByRole("button", { name: "Go" }).click();
    await expect(quin.getByText("Your turn!")).toBeVisible({ timeout: 10000 });
  }
  for (const p of [quin, rae]) await expect(p.getByTestId("game-over")).toContainText(/Rae wins|You win/, { timeout: 30000 });
  await expect(quin.getByText("Last one standing: Rae")).toBeVisible();
  await expect(quin.getByTestId("word-chain")).toContainText("gamma");
  expect(gameErrors(a.errors)).toEqual([]);
  expect(gameErrors(b.errors)).toEqual([]);
});

test("finish the story: alternating sentences, pass, title, read it together", async ({ browser }) => {
  test.setTimeout(180_000);
  const { a, b, spaceId } = await pairInSpace(browser, ["Sol", "Tia"], "Story test");
  const [sol, tia] = [a.page, b.page];
  await startTogether(sol, tia, spaceId, "Finish the Story");
  await sol.getByRole("button", { name: "Pass" }).click();
  await expect(tia.getByText("Your turn: add the next sentence.", { exact: false })).toBeVisible({ timeout: 10000 });
  let who = 1;
  for (let i = 0; i < 8; i++) {
    const p = who ? tia : sol;
    await expect(p.getByLabel("Your sentence")).toBeVisible({ timeout: 10000 });
    await p.getByLabel("Your sentence").fill(`Line ${i + 1} from ${who ? "Tia" : "Sol"}.`);
    await p.getByRole("button", { name: "Add" }).click();
    await expect((who ? sol : tia).getByTestId("story")).toContainText(`Line ${i + 1} from`, { timeout: 10000 });
    who = 1 - who;
  }
  for (const p of [sol, tia]) await expect(p.getByTestId("game-over")).toContainText("Everyone ties!", { timeout: 10000 });
  await sol.getByLabel("Story title").fill("The Night Train");
  await sol.getByRole("button", { name: "Save title" }).click();
  await expect(tia.getByTestId("game-room")).toContainText("The Night Train", { timeout: 10000 });
  await expect(tia.getByTestId("story")).toContainText("Line 8 from Sol.");
  expect(gameErrors(a.errors)).toEqual([]);
  expect(gameErrors(b.errors)).toEqual([]);
});
