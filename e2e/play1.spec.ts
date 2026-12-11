import { expect, test, type Page } from "@playwright/test";
import { pairInSpace, realErrors, startTogether } from "./helpers";
// Two screens acting at once is expected in games: the loser of a save gets a 400 "version_conflict" and retries.
const gameErrors = (e: string[]) => realErrors(e).filter((m) => !m.includes("status of 400"));

test("playground batch 1: tic-tac-toe, would you rather, spin the wheel", async ({ browser }) => {
  test.setTimeout(240_000);
  const { a, b, spaceId } = await pairInSpace(browser, ["Aya", "Ben"], "Play test 1");
  const aya = a.page;
  const ben = b.page;

  // ---------- Tic-Tac-Toe ----------
  await startTogether(aya, ben, spaceId, "Tic-Tac-Toe");
  // Game 1: Aya is X and goes first. X takes the top row.
  const sq = (p: Page, n: number) => p.getByRole("button", { name: new RegExp(`^Square ${n}( |$)`) });
  await expect(aya.getByTestId("ttt-status")).toHaveText("Your turn (X)");
  await expect(ben.getByTestId("ttt-status")).toHaveText("Aya's turn (X)");
  await expect(sq(ben, 1)).toBeDisabled();
  for (const [p, n] of [[aya, 1], [ben, 4], [aya, 2], [ben, 5], [aya, 3]] as const) {
    await expect(sq(p, n)).toBeEnabled({ timeout: 10000 });
    await sq(p, n).click();
  }
  for (const p of [aya, ben]) await expect(p.getByTestId("ttt-status")).toContainText(/Aya wins|You win/, { timeout: 10000 });
  await expect(ben.getByTestId("game-over")).toContainText("Aya wins!");
  await expect(aya.getByTestId("game-over")).toContainText("You win!");
  // Rematch swaps sides: Ben is X now.
  await ben.getByRole("button", { name: /Rematch/ }).click();
  await expect(ben.getByTestId("ttt-status")).toHaveText("Your turn (X)", { timeout: 10000 });
  await expect(aya.getByTestId("ttt-status")).toHaveText("Ben's turn (X)");

  // ---------- Would You Rather ----------
  await startTogether(aya, ben, spaceId, "Would You Rather");
  for (let round = 1; round <= 8; round++) {
    await expect(aya.getByText(`Round ${round} of 8`)).toBeVisible({ timeout: 10000 });
    await expect(ben.getByText(`Round ${round} of 8`)).toBeVisible({ timeout: 10000 });
    await aya.getByTestId("wyr-A").click();
    // Picks stay secret until everyone has picked.
    await expect(ben.getByTestId("waiting")).toContainText("Aya ✓ picked", { timeout: 10000 });
    await expect(ben.getByTestId("wyr-A")).not.toContainText("Aya");
    await ben.getByTestId(round % 2 ? "wyr-A" : "wyr-B").click();
    for (const p of [aya, ben]) await expect(p.getByTestId("wyr-result")).toBeVisible({ timeout: 10000 });
    await expect(ben.getByTestId("wyr-A")).toContainText("Aya");
    await expect(aya.getByTestId("wyr-result")).toHaveText(round % 2 ? "Totally in sync! 💞" : "Split down the middle!");
    await (round % 2 ? aya : ben).getByRole("button", { name: round === 8 ? "See results" : "Next question →" }).click();
  }
  for (const p of [aya, ben]) await expect(p.getByTestId("game-over")).toContainText("Everyone ties!", { timeout: 10000 });
  await expect(aya.getByTestId("game-over").getByTestId("scores")).toContainText("4");

  // ---------- Spin the Wheel ----------
  await startTogether(aya, ben, spaceId, "Spin the Wheel");
  await aya.getByRole("button", { name: "Date ideas" }).click();
  await expect(ben.getByRole("button", { name: "Date ideas" })).toHaveAttribute("aria-pressed", "true", { timeout: 10000 });
  await aya.getByRole("button", { name: "🎡 Spin" }).click();
  for (const p of [aya, ben]) await expect(p.getByTestId("spin-result")).toBeVisible({ timeout: 10000 });
  const gotA = await ben.getByTestId("spin-result").locator("p").nth(1).innerText();
  expect((await aya.getByTestId("spin-result").locator("p").nth(1).innerText()).trim()).toBe(gotA.trim());
  await aya.getByRole("button", { name: "✓ Done it" }).click();
  await expect(ben.getByRole("button", { name: "🎡 Spin" })).toBeVisible({ timeout: 10000 });
  await ben.getByRole("button", { name: "🎡 Spin" }).click();
  await expect(ben.getByTestId("spin-result")).toBeVisible({ timeout: 10000 });
  await ben.getByRole("button", { name: "Skip" }).click();
  await aya.getByRole("button", { name: "End game" }).click();
  for (const p of [aya, ben]) await expect(p.getByTestId("game-over")).toContainText(/Aya wins|You win/, { timeout: 10000 });

  // The shelf lists finished games with their winner.
  await ben.goto(`/s/${spaceId}/play`);
  await expect(ben.getByTestId("recent-games")).toContainText("Spin the Wheel");
  await expect(ben.getByTestId("recent-games")).toContainText("🏆 Aya");

  expect(gameErrors(a.errors)).toEqual([]);
  expect(gameErrors(b.errors)).toEqual([]);
});
