import { expect, test } from "@playwright/test";
import { makePng, pairInSpace, realErrors } from "./helpers";

/** Module 2: the Room wall, with two members watching each other's changes live. */
test("room wall: notes, photos, doodles, stickers, reactions, comments, pins, live", async ({ browser }) => {
  const { a, b } = await pairInSpace(browser, ["Mina", "Noor"]);
  const ana = a.page;
  const bo = b.page;
  for (const p of [ana, bo]) await expect(p.getByTestId("room-status")).toContainText(/Live|here now/, { timeout: 15000 });
  await expect(ana.getByText("Your wall is empty")).toBeVisible();
  // Presence: both are on the Room.
  await expect(ana.getByTestId("room-status")).toContainText("2 here now", { timeout: 15000 });

  // A note appears for the other person without refreshing.
  await ana.getByRole("button", { name: "📝 Note" }).click();
  await ana.getByLabel("Note text").fill("see you saturday ☕");
  await ana.getByRole("button", { name: "Stick it on the wall" }).click();
  const noteOnBo = bo.getByRole("button", { name: "note: see you saturday ☕" });
  await expect(noteOnBo).toBeVisible({ timeout: 10000 });

  // Bo adds a photo; Ana sees it, loaded from private storage.
  await bo.getByTestId("photo-input").setInputFiles({ name: "p.png", mimeType: "image/png", buffer: await makePng(bo) });
  await bo.getByLabel("Caption").fill("picnic day");
  await bo.getByRole("button", { name: "Pin it to the wall" }).click();
  await expect(ana.locator('[data-kind="photo"] img[alt="picnic day"]')).toBeVisible({ timeout: 10000 });
  await expect(ana.locator('[data-kind="photo"] img[alt="picnic day"]')).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/space-media\/spaces\//);

  // Ana draws a doodle.
  await ana.getByRole("button", { name: "✏️ Doodle" }).click();
  const canvas = ana.getByTestId("doodle-canvas");
  const box = (await canvas.boundingBox())!;
  await ana.mouse.move(box.x + 40, box.y + 40);
  await ana.mouse.down();
  for (let i = 0; i < 12; i++) await ana.mouse.move(box.x + 40 + i * 25, box.y + 40 + Math.sin(i) * 40);
  await ana.mouse.up();
  await ana.getByRole("button", { name: "Pin it to the wall" }).click();
  await expect(bo.locator('[data-kind="doodle"] img')).toBeVisible({ timeout: 10000 });

  // Bo adds a sticker.
  await bo.getByRole("button", { name: "✨ Sticker" }).click();
  await bo.getByRole("button", { name: "Sticker heart" }).click();
  await expect(ana.locator('[data-kind="sticker"]')).toHaveCount(1, { timeout: 10000 });

  // Bo reacts and comments on Ana's note; Ana sees both live.
  await noteOnBo.click();
  await bo.getByRole("button", { name: "❤️" }).click();
  await bo.getByLabel("Write a comment").fill("can't wait!!");
  await bo.getByRole("button", { name: "Send" }).click();
  await expect(bo.getByTestId("comments")).toContainText("can't wait!!");
  await bo.getByRole("button", { name: "Close" }).click();
  const noteOnAna = ana.getByRole("button", { name: "note: see you saturday ☕" });
  await expect(noteOnAna).toContainText("❤️", { timeout: 10000 });
  await expect(noteOnAna).toContainText("💬 1");

  // Ana pins it; Bo sees it in Pinned memories.
  await noteOnAna.click();
  await expect(ana.getByTestId("comments")).toContainText("can't wait!!");
  await ana.getByRole("button", { name: /Pin as a memory/ }).click();
  await ana.getByRole("button", { name: "Close" }).click();
  await expect(bo.getByRole("region", { name: "Pinned memories" })).toContainText("see you saturday", { timeout: 10000 });

  // Ana drags the note; Bo sees it move.
  const before = await noteOnBo.boundingBox();
  const nb = (await noteOnAna.boundingBox())!;
  // Other items may overlap the note, so grab it at a point where it's actually on top.
  const grab = await noteOnAna.evaluate((el) => {
    const r = el.getBoundingClientRect();
    for (let fy = 0.15; fy < 0.95; fy += 0.1)
      for (let fx = 0.1; fx < 0.95; fx += 0.1) {
        const x = r.left + r.width * fx;
        const y = r.top + r.height * fy;
        if (el.contains(document.elementFromPoint(x, y))) return { x, y };
      }
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await ana.mouse.move(grab.x, grab.y);
  await ana.mouse.down();
  await ana.mouse.move(grab.x + 60, grab.y + 40, { steps: 8 });
  await ana.mouse.move(grab.x + 160, grab.y + 90, { steps: 8 });
  await ana.mouse.up();
  await expect.poll(async () => (await noteOnAna.boundingBox())!.x - nb.x, { timeout: 5000 }).toBeGreaterThan(40);
  await expect.poll(async () => (await noteOnBo.boundingBox())!.x - before!.x, { timeout: 10000 }).toBeGreaterThan(40);

  // Everything survives a reload (it's in the database, not just in memory).
  await bo.reload();
  await expect(bo.getByTestId("wall-item")).toHaveCount(4);
  await expect(bo.getByRole("region", { name: "Pinned memories" })).toBeVisible();

  // Bo can't edit Ana's note (no edit button) and can't delete it (not author, not owner).
  await bo.getByRole("button", { name: "note: see you saturday ☕" }).click();
  await expect(bo.getByRole("button", { name: "✏️ Edit" })).toHaveCount(0);
  await expect(bo.getByRole("button", { name: "🗑 Remove" })).toHaveCount(0);
  await bo.getByRole("button", { name: "Close" }).click();

  // Ana edits her note, then deletes Bo's sticker as the owner; Bo sees both.
  await noteOnAna.click();
  await ana.getByRole("button", { name: "✏️ Edit" }).click();
  await ana.getByLabel("Note text").fill("see you sunday instead ☕");
  await ana.getByRole("button", { name: "Save note" }).click();
  await expect(bo.getByRole("button", { name: "note: see you sunday instead ☕" })).toBeVisible({ timeout: 10000 });
  await ana.locator('[data-kind="sticker"]').click();
  await ana.getByRole("button", { name: "🗑 Remove" }).click();
  await ana.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(bo.locator('[data-kind="sticker"]')).toHaveCount(0, { timeout: 10000 });

  expect(realErrors(a.errors), a.errors.join("\n")).toEqual([]);
  expect(realErrors(b.errors), b.errors.join("\n")).toEqual([]);
});
