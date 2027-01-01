import { test, expect } from "@playwright/test";

/** The Ledger says what's still missing, and sketches whatever was actually rolled. */
test("the Ledger sketches each roll and says what is still needed", async ({ page }) => {
  // 0.5 rolls a 4 on every die: 2d6 = 8, a Dwarf Cook, who owes no spells.
  await page.addInitScript(() => {
    Math.random = () => 0.5;
  });
  await page.goto("/");

  const status = page.getByTestId("begin-status");
  const begin = page.getByTestId("begin-btn");
  await expect(begin).toBeDisabled();
  await expect(status).toHaveText("Still needed: a name, a race roll, a class roll.");
  await expect(page.getByRole("img", { name: "No race sketched yet" })).toBeVisible();

  await page.getByTestId("race-roll-btn").click();
  await expect(page.getByRole("img", { name: "Ink sketch for the Dwarf race" })).toBeVisible();
  await page.getByTestId("class-roll-btn").click();
  await expect(page.getByRole("img", { name: "Ink sketch for the Cook class" })).toBeVisible();
  await expect(status).toHaveText("Still needed: a name.");

  await page.getByTestId("name-input").fill("Thrain");
  await expect(status).toHaveText("");
  await expect(begin).toBeEnabled();

  // Changing race table drops the roll, and its sketch with it.
  await page.getByTestId("race-table-exotic").click();
  await expect(page.getByRole("img", { name: "No race sketched yet" })).toBeVisible();
  await expect(status).toHaveText("Still needed: a race roll.");
});

test("the way back to Nerdy Gerdy is big enough to tap", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: "More from Nerdy Gerdy" });
  await expect(link).toHaveAttribute("href", "https://nerdygerdy.net/");
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
