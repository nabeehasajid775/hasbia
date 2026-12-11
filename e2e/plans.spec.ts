import { expect, test, type Page } from "@playwright/test";
import { pairInSpace, realErrors } from "./helpers";

const tomorrowLabel = (p: Page) =>
  p.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toDateString();
  });

/** Module 5: Plans. Two members share a calendar, countdowns, checklists, a bucket list and the idea picker, live. */
test("plans: events, countdown, checklist, done, bucket list, idea picker, live", async ({ browser }) => {
  const { a, b, spaceId } = await pairInSpace(browser, ["Sana", "Ravi"], "Plans test");
  const sa = a.page;
  const ra = b.page;
  for (const p of [sa, ra]) {
    await p.goto(`/s/${spaceId}/plans`);
    await expect(p.getByText("Nothing planned yet")).toBeVisible();
  }
  // Give realtime a moment to subscribe on both sides.
  await sa.waitForTimeout(1500);

  // Sana adds a plan for tomorrow evening with a to-do.
  await sa.getByRole("button", { name: "+ New plan" }).click();
  await sa.getByRole("radio", { name: /Date night/ }).click();
  await sa.getByLabel("What's the plan?").fill("Pizza night");
  await sa.getByLabel("Where").fill("Ravi's place");
  await sa.getByLabel("New to-do").fill("bring snacks");
  await sa.getByLabel("New to-do").press("Enter");
  await sa.getByLabel("New to-do").fill("pick a movie");
  await sa.getByRole("button", { name: "Add", exact: true }).click();
  await expect(sa.getByLabel("bring snacks", { exact: true })).toBeVisible();
  await sa.getByRole("button", { name: "Add to calendar" }).click();
  await expect(sa.getByTestId("next-up")).toContainText("Pizza night");

  // Ravi sees it without refreshing, with a ticking countdown.
  const nextUp = ra.getByTestId("next-up");
  await expect(nextUp).toContainText("Pizza night", { timeout: 10000 });
  await expect(nextUp).toContainText("Ravi's place");
  const cd = nextUp.getByTestId("countdown");
  await expect(cd).toBeVisible();
  const t1 = await cd.innerText();
  await ra.waitForTimeout(1300);
  expect(await cd.innerText()).not.toBe(t1);

  // Both open tomorrow on the calendar.
  const day = await tomorrowLabel(ra);
  for (const p of [sa, ra]) {
    // Tomorrow may be in next month's grid; it still shows (dimmed) in this month view unless it's a new week row.
    let cell = p.getByRole("button", { name: new RegExp(`^${day}, 1 plan`) });
    if (!(await cell.count())) {
      await p.getByRole("button", { name: "Next month" }).click();
      cell = p.getByRole("button", { name: new RegExp(`^${day}, 1 plan`) });
    }
    await cell.first().click();
    await expect(p.getByTestId("day-events")).toContainText("Pizza night");
  }

  // Ravi ticks a to-do and marks the plan done; Sana sees both live.
  await ra.getByTestId("day-events").getByLabel("bring snacks", { exact: true }).check();
  await expect(sa.getByTestId("day-events").getByLabel("bring snacks", { exact: true })).toBeChecked({ timeout: 10000 });
  await expect(sa.getByTestId("day-events").getByLabel("pick a movie", { exact: true })).not.toBeChecked();
  await ra.getByRole("button", { name: "Mark done" }).click();
  await expect(sa.getByTestId("day-events").getByRole("button", { name: "✓ Done" })).toBeVisible({ timeout: 10000 });
  await expect(sa.getByTestId("day-events")).toContainText("added by Sana");

  // Sana edits the title; Ravi sees the change.
  await sa.getByTestId("day-events").getByRole("button", { name: /Pizza night/ }).click();
  await sa.getByLabel("What's the plan?").fill("Pizza + movie night");
  await sa.getByRole("button", { name: "Save plan" }).click();
  await expect(ra.getByTestId("day-events")).toContainText("Pizza + movie night", { timeout: 10000 });

  // A yearly birthday.
  await ra.getByRole("button", { name: "+ New plan" }).click();
  await ra.getByRole("radio", { name: /Birthday/ }).click();
  await ra.getByLabel("What's the plan?").fill("Sana's birthday");
  await ra.getByLabel("Date").fill("2001-03-14");
  await ra.getByRole("button", { name: "Add to calendar" }).click();
  // A past date that repeats yearly still counts as upcoming.
  await expect(sa.locator("section").first()).toContainText("Sana's birthday", { timeout: 10000 });

  // Bucket list: Sana adds, Ravi ticks it, both see progress.
  for (const p of [sa, ra]) await p.getByRole("tab", { name: /Bucket list/ }).click();
  await expect(sa.getByText("Your bucket list is empty")).toBeVisible();
  await sa.getByLabel("New bucket list item").fill("See the northern lights");
  await sa.getByRole("button", { name: "Add", exact: true }).click();
  await expect(ra.getByTestId("bucket-item")).toContainText("See the northern lights", { timeout: 10000 });
  await ra.getByRole("button", { name: 'Mark "See the northern lights" done' }).click();
  await expect(sa.getByTestId("bucket-progress")).toHaveText("100%", { timeout: 10000 });
  await expect(sa.getByTestId("bucket-item")).toContainText("ticked by Ravi");

  // Idea picker: spin, send the pick to the bucket list, then plan another idea.
  await sa.getByRole("tab", { name: /Ideas/ }).click();
  await sa.getByRole("button", { name: /Surprise us/ }).click();
  await expect(sa.getByRole("button", { name: "🪣 Bucket list" })).toBeVisible({ timeout: 10000 });
  const picked = (await sa.getByTestId("picker-result").innerText()).split("\n").filter(Boolean).pop()!.trim();
  await sa.getByRole("button", { name: "🪣 Bucket list" }).click();
  await expect(sa.getByRole("status")).toContainText("Added to your bucket list");
  await expect(ra.getByTestId("bucket-item").filter({ hasText: picked })).toBeVisible({ timeout: 10000 });
  await expect(ra.getByTestId("bucket-progress")).toHaveText("50%");

  await sa.getByRole("button", { name: "🗓️ Plan it" }).click();
  await expect(sa.getByLabel("What's the plan?")).toHaveValue(picked);
  await sa.getByRole("button", { name: "Add to calendar" }).click();
  await expect(ra.locator("section").first()).toContainText(picked, { timeout: 10000 });

  // Ravi deletes a bucket item he didn't add? He can't: only the author or owner sees the delete button.
  await expect(ra.getByRole("button", { name: 'Delete "See the northern lights"' })).toHaveCount(0);
  await sa.getByRole("tab", { name: /Bucket list/ }).click();
  await sa.getByRole("button", { name: 'Delete "See the northern lights"' }).click({ force: true });
  await expect(ra.getByTestId("bucket-item").filter({ hasText: "northern lights" })).toHaveCount(0, { timeout: 10000 });

  expect(realErrors(a.errors)).toEqual([]);
  expect(realErrors(b.errors)).toEqual([]);
});
