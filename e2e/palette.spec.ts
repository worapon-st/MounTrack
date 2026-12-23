import { expect, test } from "@playwright/test";

test("Find reaches tasks, lists and actions, the best match first", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("doc ed");
  await expect(page.getByRole("option").first()).toContainText("Choose the doc editor");
  await expect(page.getByRole("option").first()).toContainText("Personal / Side projects / ProjTracker");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tab", { name: "Choose the doc editor" })).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Control+k");
  await page.keyboard.type("reading");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tab", { name: "Reading list" })).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Control+k");
  await page.keyboard.type("show as list");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("grid", { name: "Tasks" })).toBeVisible();
});

test("an action from Find works on the task in focus", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.keyboard.press("j");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("set prio");
  await page.keyboard.press("Enter");
  await page.keyboard.type("low");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("grid", { name: "Do today" }).getByRole("row").last()).toContainText("Write SQLite migrations");
});

test("what is typed becomes a task in the open list", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name: "Reading list", exact: true }).click();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("Sketching");
  await expect(page.getByRole("option").first()).toContainText("Create task “Sketching”");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "New task" })).toContainText("Reading list");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-task]").filter({ hasText: "Sketching" })).toBeVisible();
});
