import { expect, test, type Page } from "@playwright/test";
import { QUIZ } from "../src/lib/games/content/quiz";
import { pairInSpace, realErrors, startTogether, trioInSpace } from "./helpers";
// Two screens acting at once is expected in games: the loser of a save gets a 400 "version_conflict" and retries.
const gameErrors = (e: string[]) => realErrors(e).filter((m) => !m.includes("status of 400"));

async function scribble(p: Page, testId: string, seed = 0) {
  const box = (await p.getByTestId(testId).boundingBox())!;
  await p.mouse.move(box.x + 40 + seed * 10, box.y + 40);
  await p.mouse.down();
  for (let i = 0; i < 14; i++) await p.mouse.move(box.x + 40 + i * 20, box.y + 60 + Math.sin(i + seed) * 30);
  await p.mouse.up();
}
const blank = (p: Page, testId: string) => p.getByTestId(testId).evaluate((c: HTMLCanvasElement) => {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 200) return false;
  return true;
});

test("draw & guess: live drawing, secret word, wrong and right guesses, 4 rounds", async ({ browser }) => {
  test.setTimeout(150_000);
  const { a, b, spaceId } = await pairInSpace(browser, ["Dana", "Eli"], "Draw test");
  const [dana, eli] = [a.page, b.page];
  await startTogether(dana, eli, spaceId, "Draw & Guess");
  for (let r = 0; r < 4; r++) {
    const [drawer, guesser] = r % 2 === 0 ? [dana, eli] : [eli, dana];
    await expect(drawer.getByText(`Round ${r + 1} of 4`)).toBeVisible({ timeout: 10000 });
    await drawer.getByTestId("word-choices").getByRole("button").first().click();
    const word = (await drawer.getByTestId("draw-word").innerText()).trim();
    // The guesser only sees the word's shape, never the word.
    await expect(guesser.getByTestId("word-shape")).toBeVisible({ timeout: 10000 });
    await expect(guesser.locator("body")).not.toContainText(word);
    await expect(guesser.getByTestId("word-shape")).toHaveAttribute("aria-label", new RegExp(`${word.split(" ")[0].length}`));
    await scribble(drawer, "draw-canvas", r);
    await expect.poll(() => blank(guesser, "draw-canvas"), { timeout: 10000 }).toBe(false);
    if (r === 0) {
      await guesser.getByLabel("Your guess").fill("definitely not it");
      await guesser.getByRole("button", { name: "Guess" }).click();
      await expect(drawer.getByTestId("guess-feed")).toContainText("definitely not it", { timeout: 10000 });
    }
    await guesser.getByLabel("Your guess").fill(word.toUpperCase());
    await guesser.getByRole("button", { name: "Guess" }).click();
    for (const p of [drawer, guesser]) await expect(p.getByTestId("draw-word")).toHaveText(`It was: ${word}`, { timeout: 10000 });
    await guesser.getByRole("button", { name: r === 3 ? "See results" : "Next round →" }).click();
  }
  for (const p of [dana, eli]) await expect(p.getByTestId("game-over")).toContainText("Everyone ties!", { timeout: 10000 });
  await expect(dana.getByTestId("game-over").getByTestId("scores").first()).toContainText("8");
  expect(gameErrors(a.errors)).toEqual([]);
  expect(gameErrors(b.errors)).toEqual([]);
});

test("quick quiz: secret answers, time-up reveal, speed scoring, 8 questions", async ({ browser }) => {
  test.setTimeout(240_000);
  const { a, b, spaceId } = await pairInSpace(browser, ["Fay", "Gus"], "Quiz test");
  const [fay, gus] = [a.page, b.page];
  await startTogether(fay, gus, spaceId, "Quick Quiz");
  for (let r = 0; r < 8; r++) {
    await expect(fay.getByText(`Question ${r + 1} of 8`)).toBeVisible({ timeout: 10000 });
    const text = (await fay.getByTestId("quiz-question").innerText()).trim();
    const q = QUIZ.find((x) => x.q === text)!;
    expect(q).toBeTruthy();
    await fay.getByTestId(`quiz-option-${q.answer}`).click();
    await expect(gus.getByTestId("waiting")).toContainText("Fay ✓ answered", { timeout: 10000 });
    // Fay's pick isn't shown on Gus's screen before the reveal.
    await expect(gus.getByTestId(`quiz-option-${q.answer}`)).not.toHaveAttribute("aria-pressed", "true");
    if (r === 0) {
      // Gus doesn't answer: the 20-second clock runs out and the question reveals anyway.
      await expect(gus.getByTestId("quiz-points")).toBeVisible({ timeout: 30000 });
    } else {
      await gus.getByTestId(`quiz-option-${(q.answer + 1) % 4}`).click();
    }
    for (const p of [fay, gus]) await expect(p.getByTestId("quiz-points")).toBeVisible({ timeout: 10000 });
    await expect(gus.getByTestId("quiz-points")).toContainText(/Fay \+1[0-5]\d/);
    await expect(gus.getByTestId("quiz-points")).toContainText("You +0");
    await gus.getByRole("button", { name: r === 7 ? "See results" : "Next question →" }).click();
  }
  await expect(gus.getByTestId("game-over")).toContainText("Fay wins!", { timeout: 10000 });
  await expect(fay.getByTestId("game-over")).toContainText("You win!");
  expect(gameErrors(a.errors)).toEqual([]);
  expect(gameErrors(b.errors)).toEqual([]);
});

test("how well do you know me: 3 players, private answers, the spotlight judges", async ({ browser }) => {
  test.setTimeout(300_000);
  const { users, spaceId } = await trioInSpace(browser, ["Ivy", "Jon", "Kai"], "Know me test");
  const pages = users.map((u) => u.page);
  await startTogether(pages[0], [pages[1], pages[2]], spaceId, "How Well Do You Know Me?");
  const names = ["Ivy", "Jon", "Kai"];
  for (let r = 0; r < 9; r++) {
    const s = r % 3;
    const right = (s + 1) % 3;
    const wrong = (s + 2) % 3;
    for (const p of pages) await expect(p.getByText(`Round ${r + 1} of 9`)).toBeVisible({ timeout: 10000 });
    await expect(pages[right].getByText(`Spotlight: ${names[s]}`)).toBeVisible();
    for (const [i, ans] of [[s, `truth ${r}`], [right, `truth ${r}`], [wrong, `nope ${r}`]] as const) {
      await pages[i].getByLabel("Your answer").fill(ans);
      await pages[i].getByRole("button", { name: "Lock in" }).click();
      if (i === s) await expect(pages[wrong].locator("body")).not.toContainText(`truth ${r}`);
    }
    for (const p of pages) await expect(p.getByTestId("knowme-truth")).toContainText(`truth ${r}`, { timeout: 10000 });
    await pages[s].getByRole("button", { name: `Count ${names[right]}'s guess` }).click();
    await pages[s].getByRole("button", { name: "Done judging" }).click();
    await expect(pages[wrong].getByTestId("knowme-guesses")).toContainText("✅", { timeout: 10000 });
    await expect(pages[wrong].getByTestId("knowme-guesses")).toContainText("❌");
    await pages[wrong].getByRole("button", { name: r === 8 ? "See results" : "Next round →" }).click();
  }
  for (const p of pages) await expect(p.getByTestId("game-over")).toContainText("Everyone ties!", { timeout: 10000 });
  await expect(pages[0].getByTestId("game-over").getByTestId("scores").first()).toContainText("6");
  for (const u of users) expect(gameErrors(u.errors)).toEqual([]);
});

test("creature lab: 3 artists, hidden parts, edge strips, reveal, name, pin to the Room", async ({ browser }) => {
  test.setTimeout(240_000);
  const { users, spaceId } = await trioInSpace(browser, ["Lou", "Max", "Noa"], "Creature test");
  const pages = users.map((u) => u.page);
  await startTogether(pages[0], [pages[1], pages[2]], spaceId, "Creature Lab");
  const drawn: number[] = [];
  for (const part of ["head", "body", "legs"]) {
    for (const p of pages) await expect(p.getByText(new RegExp(`the ${part}`)).first()).toBeVisible({ timeout: 10000 });
    let artist = -1;
    for (const [i, p] of pages.entries()) if (await p.getByTestId("creature-canvas").isVisible()) artist = i;
    expect(artist).toBeGreaterThanOrEqual(0);
    drawn.push(artist);
    for (const [i, p] of pages.entries()) if (i !== artist) await expect(p.getByText("No peeking.")).toBeVisible();
    if (part !== "head") await expect(pages[artist].getByTestId("edge-strip")).toBeVisible();
    else await expect(pages[artist].getByTestId("edge-strip")).toHaveCount(0);
    await scribble(pages[artist], "creature-canvas", drawn.length);
    await pages[artist].getByRole("button", { name: "Done, pass it on" }).click();
  }
  expect(new Set(drawn).size).toBe(3);
  for (const p of pages) {
    const reveal = p.getByTestId("creature-reveal");
    await expect(reveal).toBeVisible({ timeout: 10000 });
    await expect(reveal.locator("img")).toHaveCount(3, { timeout: 15000 });
  }
  await pages[1].getByLabel("Creature name").fill("Blobby");
  await pages[1].getByRole("button", { name: "Name it" }).click();
  await expect(pages[2].getByTestId("creature-reveal")).toContainText("Blobby", { timeout: 10000 });
  await pages[2].getByRole("button", { name: /Pin to the Room/ }).click();
  await expect(pages[2].getByRole("status")).toContainText("Pinned to your Room wall");
  await pages[0].getByRole("button", { name: "Finish" }).click();
  for (const p of pages) await expect(p.getByTestId("game-over")).toBeVisible({ timeout: 10000 });
  await pages[0].goto(`/s/${spaceId}`);
  await expect(pages[0].locator('[data-kind="photo"] img[alt="Blobby 🐙"]')).toBeVisible({ timeout: 10000 });
  for (const u of users) expect(gameErrors(u.errors)).toEqual([]);
});
