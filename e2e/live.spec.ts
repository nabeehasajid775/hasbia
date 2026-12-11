import { expect, test } from "@playwright/test";
import { pairInSpace, realErrors } from "./helpers";

// Two browsers with Chrome's simulated cameras. This proves the WebRTC flow on one
// machine; it does not prove connections across strict home or mobile networks.
test.use({
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  permissions: ["camera"],
});
test.setTimeout(120_000);

test("live booth: two members see each other, shoot together, both get the combined photo", async ({ browser }) => {
  const { a, b, spaceId } = await pairInSpace(browser, ["Ivy", "Jun"], "Live test");
  const ivy = a.page;
  const jun = b.page;

  // Ivy starts a live booth and turns on her camera.
  await ivy.goto(`/s/${spaceId}/booth`);
  await ivy.getByRole("link", { name: "Start a live booth" }).click();
  await expect(ivy).toHaveURL(/\/booth\/live\//);
  await expect(ivy.getByRole("heading", { name: "Live booth", exact: true })).toBeVisible();
  await ivy.getByRole("button", { name: "Turn on camera" }).click();
  await expect(ivy.getByText("Waiting for your people")).toBeVisible({ timeout: 15000 });

  // Jun sees it in the lobby on the Booth page and joins.
  await jun.goto(`/s/${spaceId}/booth`);
  await expect(jun.getByTestId("live-lobby")).toContainText("Ivy's live booth", { timeout: 15000 });
  await jun.getByRole("link", { name: "Join" }).click();
  await expect(jun).toHaveURL(/\/booth\/live\//);
  await expect(jun.getByRole("heading", { name: "Live booth", exact: true })).toBeVisible();
  await jun.getByRole("button", { name: "Turn on camera" }).click();

  // Both see two tiles, and the remote video is actually playing.
  for (const p of [ivy, jun]) {
    await expect(p.getByTestId("live-status")).toHaveText("2 in the booth", { timeout: 20000 });
    await expect(p.getByTestId("peer-state")).toHaveCount(0, { timeout: 20000 });
    await expect
      .poll(() => p.getByTestId("remote-video").evaluate((v: HTMLVideoElement) => v.videoWidth > 0 && v.readyState >= 2), { timeout: 20000 })
      .toBe(true);
  }
  await expect(jun.getByText("Ivy is hosting")).toBeVisible();

  // Ivy (host) picks a layout; Jun's view follows. Then the shared countdown.
  await ivy.getByRole("button", { name: /Side by side/ }).click();
  await expect(jun.getByRole("button", { name: /Side by side/ })).toHaveAttribute("aria-pressed", "true");
  await ivy.getByRole("button", { name: "Start the countdown" }).click();
  // Countdown shows on both screens.
  await expect(ivy.getByTestId("live-count")).toBeVisible({ timeout: 5000 });
  await expect(jun.getByTestId("live-count")).toBeVisible({ timeout: 5000 });

  // Both end up decorating the same combined photo.
  for (const p of [ivy, jun]) {
    await expect(p.getByText(/Taken together by Ivy & Jun/)).toBeVisible({ timeout: 30000 });
    await expect(p.getByRole("button", { name: "Save to Live test" })).toBeVisible();
  }
  // The combined photo is side by side: wider than tall.
  const ratio = await ivy.locator("canvas").first().evaluate((c: HTMLCanvasElement) => c.width / c.height);
  expect(ratio).toBeGreaterThan(0.9);

  await ivy.getByRole("button", { name: "Save to Live test" }).click();
  await expect(ivy.getByText("Saved to Live test ✿")).toBeVisible({ timeout: 15000 });
  await jun.getByRole("button", { name: "Save to Live test" }).click();
  await expect(jun.getByText("Saved to Live test ✿")).toBeVisible({ timeout: 15000 });

  // Again with the 3-photo strip: the host's "Take another" brings everyone back to the lobby.
  await ivy.getByRole("button", { name: "Take another" }).click();
  await expect(jun.getByRole("button", { name: /Photo strip/ })).toBeVisible({ timeout: 10000 });
  await ivy.getByRole("button", { name: /Photo strip/ }).click();
  await expect(jun.getByRole("button", { name: /Photo strip/ })).toHaveAttribute("aria-pressed", "true");
  await ivy.getByRole("button", { name: "Start the countdown" }).click();
  for (const p of [ivy, jun]) await expect(p.getByText(/Taken together by Ivy & Jun/)).toBeVisible({ timeout: 40000 });
  const tall = await jun.locator("canvas").first().evaluate((c: HTMLCanvasElement) => c.width / c.height);
  expect(tall).toBeLessThan(0.9);
  await jun.getByRole("button", { name: "Save to Live test" }).click();
  await expect(jun.getByText("Saved to Live test ✿")).toBeVisible({ timeout: 15000 });
  await jun.goto(`/s/${spaceId}/booth/collection`);
  await expect(jun.getByTestId("strip")).toHaveCount(3);

  // Disconnects: Jun has left the booth page, so Ivy's booth drops back to waiting for people.
  await ivy.getByRole("button", { name: "Retake" }).click();
  await expect(ivy.getByText("Waiting for your people")).toBeVisible({ timeout: 20000 });

  expect(realErrors(a.errors), a.errors.join("\n")).toEqual([]);
  expect(realErrors(b.errors), b.errors.join("\n")).toEqual([]);
});
