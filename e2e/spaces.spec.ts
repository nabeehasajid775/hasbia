import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Module 1 acceptance test: three separate browser users against real Supabase.
 * Ana makes a duo Space and invites Bo by link; Cy (an outsider) can't see it or join it;
 * then Ana makes a group Space, Cy joins it, Bo leaves the duo, and ownership rules hold.
 */
const run = Date.now().toString(36);
const users = {
  ana: { name: "Ana", email: `ana-${run}@hasbia.test`, password: "password-ana-1" },
  bo: { name: "Bo", email: `bo-${run}@hasbia.test`, password: "password-bo-1" },
  cy: { name: "Cy", email: `cy-${run}@hasbia.test`, password: "password-cy-1" },
};

async function newUser(browser: Browser) {
  const ctx = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return { page, errors };
}

async function signUp(page: Page, u: { name: string; email: string; password: string }, path = "/signup") {
  await page.goto(path);
  await page.getByLabel("Your name").fill(u.name);
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password").fill(u.password);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function createSpace(page: Page, opts: { name: string; vibe: string; size: "Duo" | "Group" }) {
  await page.goto("/spaces");
  const newBtn = page.getByRole("button", { name: /New Space/ });
  const nameField = page.getByLabel("Name your Space");
  // The list streams in: wait until either the "New Space" tile or the open form is there.
  await expect(newBtn.or(nameField)).toBeVisible();
  if (await newBtn.isVisible()) await newBtn.click();
  await page.getByText(opts.vibe, { exact: true }).click();
  await page.getByText(opts.size, { exact: false }).first().click();
  await page.getByLabel("Name your Space").fill(opts.name);
  await page.getByRole("button", { name: "Create Space" }).click();
  await page.waitForURL(/\/s\/[0-9a-f-]{36}/);
  return page.url().match(/\/s\/([0-9a-f-]{36})/)![1];
}

async function makeInvite(page: Page) {
  await page.getByRole("button", { name: /Make an invite link|New link/ }).first().click();
  const input = page.getByTestId("invite-url").first();
  await expect(input).toHaveValue(/\/join\/[0-9a-f]{16}$/);
  return input.inputValue();
}

test("three users: invite, join, privacy, leave", async ({ browser }) => {
  const ana = await newUser(browser);
  const bo = await newUser(browser);
  const cy = await newUser(browser);

  // Sign up all three (local Supabase has email confirmation off, like a dev project).
  await signUp(ana.page, users.ana);
  await expect(ana.page).toHaveURL(/\/spaces$/);
  await expect(ana.page.getByText("No Spaces yet")).toBeVisible();

  // Ana: a duo Space
  const duoId = await createSpace(ana.page, { name: "Ana & Bo", vibe: "Best friends", size: "Duo" });
  await expect(ana.page.getByTestId("space-name")).toHaveText("Ana & Bo");
  await expect(ana.page.getByTitle("Ana").first()).toBeVisible();
  const invite = await makeInvite(ana.page);
  const invitePath = new URL(invite).pathname;

  // Bo opens the invite signed out, signs up from it, and joins.
  await bo.page.goto(invitePath);
  await expect(bo.page.getByTestId("invite-space-name")).toHaveText("Ana & Bo");
  await bo.page.getByRole("link", { name: "Create an account to join" }).click();
  await expect(bo.page.getByText("go straight to your invite")).toBeVisible();
  await bo.page.getByLabel("Your name").fill(users.bo.name);
  await bo.page.getByLabel("Email").fill(users.bo.email);
  await bo.page.getByLabel("Password").fill(users.bo.password);
  await bo.page.getByRole("button", { name: "Create account" }).click();
  await expect(bo.page).toHaveURL(new RegExp(`${invitePath}$`));
  await bo.page.getByRole("button", { name: "Join Ana & Bo" }).click();
  await expect(bo.page).toHaveURL(new RegExp(`/s/${duoId}$`));
  await expect(bo.page.getByTitle("Ana").first()).toBeVisible();
  await expect(bo.page.getByTitle("Bo").first()).toBeVisible();

  // Ana's view shows Bo now, and the duo is full so no more invites are offered.
  await ana.page.goto(`/s/${duoId}/settings`);
  await expect(ana.page.getByTestId("settings-member")).toHaveCount(2);
  await expect(ana.page.getByText("Every spot is taken")).toBeVisible();

  // Cy: outsider. Can't open the Space, can't join the full duo, sees no Spaces.
  await signUp(cy.page, users.cy);
  await expect(cy.page).toHaveURL(/\/spaces$/);
  await expect(cy.page.getByText("No Spaces yet")).toBeVisible();
  // Pages stream, so the status may already be 200; what matters is that nothing from the Space renders.
  await cy.page.goto(`/s/${duoId}`);
  await expect(cy.page.getByTestId("not-found")).toBeVisible();
  await expect(cy.page.getByText("Ana & Bo")).toHaveCount(0);
  await cy.page.goto(invitePath);
  await expect(cy.page.getByText("Ana & Bo is full")).toBeVisible();
  await expect(cy.page.getByRole("button", { name: /Join/ })).toHaveCount(0);

  // Ana: a second Space (group). Cy joins it. Ana now has two Spaces and can switch.
  const groupId = await createSpace(ana.page, { name: "The Crew", vibe: "Friend group", size: "Group" });
  const groupInvite = new URL(await makeInvite(ana.page)).pathname;
  await cy.page.goto(groupInvite);
  await cy.page.getByRole("button", { name: "Join The Crew" }).click();
  await expect(cy.page).toHaveURL(new RegExp(`/s/${groupId}$`));
  await ana.page.goto("/spaces");
  await expect(ana.page.getByRole("link", { name: /Ana & Bo/ })).toBeVisible();
  await expect(ana.page.getByRole("link", { name: /The Crew/ })).toBeVisible();
  // Cy still can't see the duo, and sees only The Crew.
  await cy.page.goto("/spaces");
  await expect(cy.page.getByRole("link", { name: /The Crew/ })).toBeVisible();
  await expect(cy.page.getByText("Ana & Bo")).toHaveCount(0);

  // Non-owner can't change settings (fieldset disabled), owner can rename.
  await cy.page.goto(`/s/${groupId}/settings`);
  await expect(cy.page.getByText("Only the owner can change")).toBeVisible();
  await ana.page.goto(`/s/${groupId}/settings`);
  await ana.page.getByLabel("Name", { exact: true }).fill("The Crew ✨");
  await ana.page.getByRole("button", { name: "Save changes" }).click();
  await expect(ana.page.getByText("Saved ✓")).toBeVisible();
  await cy.page.reload();
  await expect(cy.page.getByTestId("space-name")).toHaveText("The Crew ✨");

  // Bo leaves the duo: it disappears from Bo's list, and Ana sees one member again.
  await bo.page.goto(`/s/${duoId}/settings`);
  await bo.page.getByRole("button", { name: "Leave Space" }).click();
  await bo.page.getByRole("button", { name: "Yes, leave" }).click();
  await expect(bo.page).toHaveURL(/\/spaces\?left=1$/);
  await expect(bo.page.getByText("No Spaces yet")).toBeVisible();
  await bo.page.goto(`/s/${duoId}`);
  await expect(bo.page.getByTestId("not-found")).toBeVisible();
  await expect(bo.page.getByText("Ana & Bo")).toHaveCount(0);
  await ana.page.goto(`/s/${duoId}/settings`);
  await expect(ana.page.getByTestId("settings-member")).toHaveCount(1);

  // Owner leaves the group: ownership passes to Cy.
  await ana.page.goto(`/s/${groupId}/settings`);
  await ana.page.getByRole("button", { name: "Leave Space" }).click();
  await ana.page.getByRole("button", { name: "Yes, leave" }).click();
  await expect(ana.page).toHaveURL(/\/spaces\?left=1$/);
  await cy.page.goto(`/s/${groupId}/settings`);
  await expect(cy.page.getByRole("button", { name: "Save changes" })).toBeVisible();
  await expect(cy.page.getByText("Delete this Space")).toBeVisible();

  // Cy deletes it.
  await cy.page.getByLabel("Type the Space name to confirm").fill("The Crew ✨");
  await cy.page.getByRole("button", { name: "Delete forever" }).click();
  await expect(cy.page).toHaveURL(/\/spaces\?deleted=1$/);
  await expect(cy.page.getByText("No Spaces yet")).toBeVisible();

  // Sign out and back in.
  await ana.page.goto("/me");
  await ana.page.getByRole("button", { name: "Sign out" }).click();
  await expect(ana.page).toHaveURL("/");
  await ana.page.goto("/login");
  await ana.page.getByLabel("Email").fill(users.ana.email);
  await ana.page.getByLabel("Password").fill("wrong-password");
  await ana.page.getByRole("button", { name: "Sign in" }).click();
  await expect(ana.page.getByText("don't match")).toBeVisible();
  await ana.page.getByLabel("Password").fill(users.ana.password);
  await ana.page.getByRole("button", { name: "Sign in" }).click();
  await expect(ana.page).toHaveURL(/\/spaces$/);
  await expect(ana.page.getByRole("link", { name: /Ana & Bo/ })).toBeVisible();

  const real = (e: string[]) => e.filter((m) => !/404|Not Found|favicon/i.test(m));
  expect(real(ana.errors), ana.errors.join("\n")).toEqual([]);
  expect(real(bo.errors), bo.errors.join("\n")).toEqual([]);
  expect(real(cy.errors), cy.errors.join("\n")).toEqual([]);
});

test("profile: name, colour and avatar upload", async ({ browser }) => {
  const { page } = await newUser(browser);
  await signUp(page, { name: "Dee", email: `dee-${run}@hasbia.test`, password: "password-dee-1" });
  await expect(page).toHaveURL(/\/spaces$/);
  await page.goto("/me");
  await page.getByLabel("Your name").fill("Dee Dee");
  await page.getByLabel("A little about you").fill("hello");
  await page.getByLabel("Colour #5fae7a").check({ force: true });
  // A real 300x200 PNG drawn in the browser, so it exercises the square crop.
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 200;
    const g = c.getContext("2d")!;
    g.fillStyle = "#f25c78";
    g.fillRect(0, 0, 300, 200);
    g.fillStyle = "#ffe08a";
    g.beginPath();
    g.arc(150, 100, 60, 0, Math.PI * 2);
    g.fill();
    return c.toDataURL("image/png");
  });
  const png = Buffer.from(dataUrl.split(",")[1], "base64");
  await page.getByTestId("avatar-input").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("button", { name: "Change photo" })).toBeVisible();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved ✓")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Your name")).toHaveValue("Dee Dee");
  // Avatar now comes back as a signed URL from private storage.
  await expect(page.locator('img[src*="/storage/v1/object/sign/space-media/avatars/"]').first()).toBeVisible();
});
