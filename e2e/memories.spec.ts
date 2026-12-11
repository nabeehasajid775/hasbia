import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { makePng, pairInSpace, realErrors } from "./helpers";

const DB = process.env.E2E_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
/** Move a sealed item's opening time (as a superuser), standing in for the clock moving forward. */
function opensIn(seconds: number, where: string) {
  execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-c", "set session_replication_role = replica", "-c", `update public.items set unlock_at = now() + interval '${seconds} seconds' where ${where}`]);
}

async function tab(p: Page, name: RegExp) {
  await p.getByRole("tab", { name }).click();
}

/** Module 6: Memories. Timeline, letters (sealed and open), time capsules, occasions and collections, between two members. */
test("memories: timeline, sealed letters, capsules, occasions, collections", async ({ browser }) => {
  test.setTimeout(180_000);
  const { a, b, spaceId } = await pairInSpace(browser, ["Hana", "Zaid"], "Memories test");
  const ha = a.page;
  const za = b.page;
  for (const p of [ha, za]) {
    await p.goto(`/s/${spaceId}/memories`);
    await expect(p.getByText("Your story starts here")).toBeVisible();
    await expect(p.getByTestId("memories-status")).toHaveText(/Live/, { timeout: 15000 });
  }
  await ha.waitForTimeout(1000);

  // A photo from the past lands on both timelines, under its own month.
  await ha.getByRole("button", { name: "+ Add a memory" }).click();
  await ha.getByTestId("memory-photo-input").setInputFiles({ name: "beach.png", mimeType: "image/png", buffer: await makePng(ha) });
  await ha.getByLabel("Caption").fill("beach day");
  await ha.getByLabel("When did it happen?").fill("2024-06-15");
  await ha.getByRole("button", { name: "Save to our timeline" }).click();
  const zTimeline = za.getByTestId("timeline");
  await expect(zTimeline).toContainText("beach day", { timeout: 10000 });
  await expect(zTimeline).toContainText("June 2024");
  await expect(zTimeline.locator("img").first()).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/space-media\//);

  // Zaid reacts and comments; Hana sees both.
  await zTimeline.getByRole("button", { name: /beach day/ }).click();
  await za.getByRole("button", { name: "❤️" }).click();
  await za.getByLabel("Write a comment").fill("best day");
  await za.getByRole("button", { name: "Send" }).click();
  await expect(za.getByTestId("comments")).toContainText("best day");
  await za.getByRole("button", { name: "Close" }).click();
  await ha.getByTestId("timeline").getByRole("button", { name: /beach day/ }).click();
  await expect(ha.getByTestId("comments")).toContainText("best day", { timeout: 10000 });
  await expect(ha.getByRole("button", { name: /❤️/ })).toContainText("1");

  // Hana redates it; Zaid sees it move.
  await ha.getByLabel("When it happened").fill("2023-01-02");
  await ha.getByRole("button", { name: "Save date" }).click();
  await ha.getByRole("button", { name: "Close" }).click();
  await expect(zTimeline).toContainText("January 2023", { timeout: 10000 });
  await expect(zTimeline).not.toContainText("June 2024");

  // Hana seals a letter for Zaid until tomorrow: Zaid only sees that one is waiting.
  await tab(ha, /Letters/);
  await tab(za, /Letters/);
  await ha.getByRole("button", { name: /Start writing/ }).click();
  await ha.getByRole("dialog").getByRole("button", { name: "Zaid", exact: true }).click();
  await ha.getByLabel("Letter title").fill("For later");
  await ha.getByLabel("Your letter").fill("secret words for tomorrow");
  await ha.getByText("Seal it until a date").click();
  await ha.getByRole("button", { name: "Seal and send" }).click();
  await expect(ha.getByTestId("letters-sent")).toContainText(/to Zaid · opens in/);
  const sealed = za.getByTestId("sealed-letters");
  await expect(sealed).toContainText("A sealed letter from Hana", { timeout: 10000 });
  await expect(za.getByRole("tab", { name: /Letters \(1 sealed\)/ })).toBeVisible();
  await expect(za.locator("body")).not.toContainText("secret words");
  await expect(za.locator("body")).not.toContainText("For later");

  // An open letter to everyone arrives straight away.
  await ha.getByRole("button", { name: /Start writing/ }).click();
  await ha.getByLabel("Your letter").fill("thank you for today");
  await ha.getByRole("button", { name: "Send letter" }).click();
  await expect(za.getByTestId("letters-for-me")).toContainText("thank you for today", { timeout: 10000 });
  await za.getByTestId("letters-for-me").getByRole("button", { name: /thank you/ }).click();
  await expect(za.getByTestId("letter-paper")).toContainText("To everyone · from Hana");
  await za.getByRole("button", { name: "Close" }).click();

  // The clock reaches the sealed letter's time: it opens on Zaid's screen without a refresh.
  opensIn(6, `data->>'body' = 'secret words for tomorrow'`);
  await za.reload();
  await tab(za, /Letters/);
  await expect(za.getByTestId("sealed-letters")).toContainText(/in \d+s/);
  await expect(za.getByTestId("letters-for-me")).toContainText("secret words for tomorrow", { timeout: 20000 });
  await expect(za.getByTestId("sealed-letters")).toHaveCount(0);

  // Time capsule: Zaid buries one, both add to it, nobody sees inside until it opens.
  await tab(za, /Time capsules/);
  await tab(ha, /Time capsules/);
  await za.getByRole("button", { name: "+ New capsule" }).click();
  await za.getByLabel("Name").fill("Future us");
  await za.getByRole("button", { name: "Bury the capsule" }).click();
  const hCapsule = ha.getByTestId("capsule");
  await expect(hCapsule).toContainText("Future us", { timeout: 10000 });
  await expect(hCapsule).toContainText("started by Zaid");
  await hCapsule.getByRole("button", { name: /Add something/ }).click();
  await ha.getByLabel("Capsule note").fill("hello future zaid");
  await ha.getByRole("button", { name: "Put it in" }).click();
  await expect(za.getByTestId("capsule-count")).toHaveText(/1 thing inside from 1 person/, { timeout: 10000 });
  await expect(za.locator("body")).not.toContainText("hello future zaid");
  await za.getByTestId("capsule").getByRole("button", { name: /Add something/ }).click();
  await za.getByLabel("Capsule note").fill("hello future hana");
  await za.getByTestId("capsule-photo-input").setInputFiles({ name: "c.png", mimeType: "image/png", buffer: await makePng(za, 200, 200) });
  await za.getByRole("button", { name: "Put it in" }).click();
  await expect(hCapsule.getByTestId("capsule-count")).toHaveText(/2 things inside from 2 people/, { timeout: 10000 });
  await expect(ha.locator("body")).not.toContainText("hello future hana");

  opensIn(5, `kind = 'capsule' and data->>'title' = 'Future us'`);
  for (const p of [ha, za]) {
    await p.reload();
    await tab(p, /Time capsules/);
  }
  for (const p of [ha, za]) {
    const opened = p.getByTestId("opened-capsule");
    await expect(opened).toContainText("hello future zaid", { timeout: 20000 });
    await expect(opened).toContainText("hello future hana");
    await expect(opened.locator("img")).toHaveCount(1);
  }

  // Occasions: a birthday in Plans shows up with a nudge to write a letter that opens on the day.
  await za.goto(`/s/${spaceId}/plans`);
  await za.getByRole("button", { name: "+ New plan" }).click();
  await za.getByRole("radio", { name: /Birthday/ }).click();
  await za.getByLabel("What's the plan?").fill("Hana's birthday");
  const bday = await za.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return `2000-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  await za.getByLabel("Date").fill(bday);
  await za.getByRole("button", { name: "Add to calendar" }).click();
  await expect(za.getByTestId("next-up").or(za.getByTestId("upcoming")).first()).toBeVisible();
  await za.goto(`/s/${spaceId}/memories`);
  const occ = za.getByTestId("occasions");
  await expect(occ).toContainText("Hana's birthday");
  await expect(occ).toContainText("In 5 days");
  await occ.getByRole("button", { name: /Write for it/ }).click();
  await expect(za.getByRole("dialog", { name: "A letter for Hana's birthday" })).toBeVisible();
  await expect(za.getByLabel("Opens on")).toBeVisible();
  await za.getByRole("dialog").getByRole("button", { name: "Hana", exact: true }).click();
  await za.getByLabel("Your letter").fill("happy birthday!!");
  await za.getByRole("button", { name: "Seal and send" }).click();
  await tab(ha, /Letters/);
  await expect(ha.getByTestId("sealed-letters")).toContainText("A sealed letter from Zaid", { timeout: 10000 });
  await expect(ha.getByTestId("sealed-letters")).toContainText(/in [45]d/);

  // Collections are shared: Hana makes one and adds the photo; Zaid sees it.
  await tab(ha, /Collections/);
  await ha.getByLabel("New collection name").fill("Trips");
  await ha.getByRole("button", { name: "Create" }).click();
  await expect(ha.getByTestId("collections")).toContainText("Trips");
  await tab(ha, /Timeline/);
  await ha.getByTestId("timeline").getByRole("button", { name: /beach day/ }).click();
  await ha.getByRole("button", { name: /Trips/ }).click();
  await expect(ha.getByRole("button", { name: /✓ 📁 Trips/ })).toBeVisible();
  await ha.getByRole("button", { name: "Close" }).click();
  await tab(za, /Collections/);
  await expect(za.getByTestId("collections")).toContainText("1 memory", { timeout: 10000 });
  await za.getByTestId("collections").getByRole("button", { name: /Trips/ }).click();
  await expect(za.getByTestId("collection-view").locator("img")).toHaveCount(1);

  // The timeline gathers opened letters and the opened capsule too.
  await tab(za, /Timeline/);
  await expect(za.getByTestId("timeline")).toContainText("For later");
  await expect(za.getByTestId("timeline")).toContainText("time capsule opened · 2 things inside");

  expect(realErrors(a.errors)).toEqual([]);
  expect(realErrors(b.errors)).toEqual([]);
});
