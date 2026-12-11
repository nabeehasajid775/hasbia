import { expect, type Browser, type Page } from "@playwright/test";

export const run = Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);

export async function newUser(browser: Browser) {
  const ctx = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return { page, errors };
}

export async function signUp(page: Page, name: string) {
  const email = `${name.toLowerCase()}-${run}@hasbia.test`;
  await page.goto("/signup");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/spaces$/);
  return email;
}

export async function createSpace(page: Page, opts: { name: string; vibe: string; size: "Duo" | "Group" }) {
  await page.goto("/spaces");
  const newBtn = page.getByRole("button", { name: /New Space/ });
  const nameField = page.getByLabel("Name your Space");
  await expect(newBtn.or(nameField)).toBeVisible();
  if (await newBtn.isVisible()) await newBtn.click();
  await page.getByText(opts.vibe, { exact: true }).click();
  await page.getByText(opts.size, { exact: false }).first().click();
  await page.getByLabel("Name your Space").fill(opts.name);
  await page.getByRole("button", { name: "Create Space" }).click();
  await page.waitForURL(/\/s\/[0-9a-f-]{36}/);
  return page.url().match(/\/s\/([0-9a-f-]{36})/)![1];
}

export async function makeInvite(page: Page) {
  await page.getByRole("button", { name: /Make an invite link|New link/ }).first().click();
  const input = page.getByTestId("invite-url").first();
  await expect(input).toHaveValue(/\/join\/[0-9a-f]{16}$/);
  return new URL(await input.inputValue()).pathname;
}

/** Two signed-up users sharing a fresh Space; both end on the Room page. */
export async function pairInSpace(browser: Browser, names: [string, string], space = "Room test") {
  const a = await newUser(browser);
  const b = await newUser(browser);
  await signUp(a.page, names[0]);
  const spaceId = await createSpace(a.page, { name: space, vibe: "Best friends", size: "Duo" });
  const invite = await makeInvite(a.page);
  await signUp(b.page, names[1]);
  await b.page.goto(invite);
  await b.page.getByRole("button", { name: /^Join/ }).click();
  await expect(b.page).toHaveURL(new RegExp(`/s/${spaceId}$`));
  await a.page.goto(`/s/${spaceId}`);
  return { a, b, spaceId };
}

export async function makePng(page: Page, w = 300, h = 200) {
  const dataUrl = await page.evaluate(
    ([w, h]) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d")!;
      g.fillStyle = "#9bc9a5";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#f25c78";
      g.beginPath();
      g.arc(w / 2, h / 2, Math.min(w, h) / 3, 0, Math.PI * 2);
      g.fill();
      return c.toDataURL("image/png");
    },
    [w, h],
  );
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

export const realErrors = (e: string[]) => e.filter((m) => !/favicon|404/i.test(m));

/** Three signed-up users in a fresh group Space; all end on the Room page. */
export async function trioInSpace(browser: Browser, names: [string, string, string], space = "Trio test") {
  const users = [await newUser(browser), await newUser(browser), await newUser(browser)];
  await signUp(users[0].page, names[0]);
  const spaceId = await createSpace(users[0].page, { name: space, vibe: "Friend group", size: "Group" });
  const invite = await makeInvite(users[0].page);
  for (const [i, u] of users.slice(1).entries()) {
    await signUp(u.page, names[i + 1]);
    await u.page.goto(invite);
    await u.page.getByRole("button", { name: /^Join/ }).click();
    await expect(u.page).toHaveURL(new RegExp(`/s/${spaceId}$`));
  }
  return { users, spaceId };
}

/** Host starts a game from the shelf; guests join it from "Happening now". Returns once everyone is in the live room. */
export async function startTogether(host: Page, guests: Page | Page[], spaceId: string, gameName: string) {
  const others = Array.isArray(guests) ? guests : [guests];
  await host.goto(`/s/${spaceId}/play`);
  for (const g of others) await g.goto(`/s/${spaceId}/play`);
  await host.getByRole("button", { name: `Start ${gameName}` }).click();
  await host.waitForURL(/\/play\/[0-9a-f-]{36}$/);
  const url = new URL(host.url()).pathname;
  await expect(host.getByTestId("lobby-players")).toContainText("You");
  for (const [i, g] of others.entries()) {
    const card = g.getByTestId("live-games").getByRole("link", { name: new RegExp(gameName.replace(/[?]/g, "\\?")) }).first();
    await expect(card).toBeVisible({ timeout: 10000 });
    await card.click();
    await g.waitForURL(new RegExp(`${url}$`));
    await g.getByRole("button", { name: "Join game" }).click();
    await expect(host.getByTestId("lobby-players").locator("li")).toHaveCount(i + 2, { timeout: 10000 });
  }
  await host.getByRole("button", { name: "Start game" }).click();
  for (const p of [host, ...others]) await expect(p.getByTestId("game-room")).toBeVisible({ timeout: 10000 });
  return url;
}
