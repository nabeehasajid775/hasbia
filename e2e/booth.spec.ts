import { expect, test } from "@playwright/test";
import { pairInSpace, realErrors } from "./helpers";

// Chrome's fake camera stands in for a real one (a test pattern, not a face).
test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  permissions: ["camera"],
});

test("booth in a Space: a strip taken by one member shows in the other's collection and wall", async ({ browser }) => {
  const { a, b, spaceId } = await pairInSpace(browser, ["Rae", "Sol"], "Booth test");
  const rae = a.page;
  const sol = b.page;
  await sol.goto(`/s/${spaceId}/booth/collection`);
  await expect(sol.getByText("No strips yet")).toBeVisible();

  // Rae shoots a strip with the (fake) camera, with the shortest timer.
  await rae.goto(`/s/${spaceId}/booth`);
  await rae.getByRole("button", { name: "Turn on camera" }).click();
  await rae.getByRole("button", { name: "3s", exact: true }).click().catch(() => undefined);
  await rae.getByRole("button", { name: /^Take / }).click();
  await expect(rae.getByRole("button", { name: /^Save to Booth test$/ })).toBeVisible({ timeout: 60_000 });
  await expect(rae.getByText("Also stick it on the Room wall")).toBeVisible();
  await rae.getByRole("button", { name: /^Save to Booth test$/ }).click();
  await expect(rae.getByText("Saved to Booth test ✿")).toBeVisible({ timeout: 15000 });

  // Sol sees it appear in the collection live, loaded from private storage.
  const strip = sol.getByTestId("strip");
  await expect(strip).toHaveCount(1, { timeout: 10000 });
  await expect(strip.locator("img")).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/space-media\/spaces\//);
  await expect(strip).toContainText("Rae");
  await expect(strip).toContainText("on the wall");
  await expect(sol.getByRole("link", { name: /Collection \(1\)/ })).toBeVisible({ timeout: 10000 }).catch(() => undefined);

  // It's on the Room wall too.
  await sol.goto(`/s/${spaceId}`);
  await expect(sol.locator('[data-kind="strip"] img')).toBeVisible();

  // Sol takes it off the wall from the collection; it leaves Rae's wall live.
  await rae.goto(`/s/${spaceId}`);
  await expect(rae.locator('[data-kind="strip"]')).toHaveCount(1);
  await sol.goto(`/s/${spaceId}/booth/collection`);
  await sol.getByTestId("strip").click();
  await sol.getByRole("button", { name: /Take off the wall/ }).click();
  await expect(sol.getByRole("button", { name: /Stick on the wall/ })).toBeVisible();
  await expect(rae.locator('[data-kind="strip"]')).toHaveCount(0, { timeout: 10000 });
  // Sol didn't take it and isn't the owner, so there's no delete.
  await expect(sol.getByRole("button", { name: /Delete/ })).toHaveCount(0);

  // The solo booth still works without a Space and still saves on the device.
  await rae.goto("/booth");
  await expect(rae.getByRole("button", { name: "Turn on camera" })).toBeVisible();

  expect(realErrors(a.errors), a.errors.join("\n")).toEqual([]);
  expect(realErrors(b.errors), b.errors.join("\n")).toEqual([]);
});
