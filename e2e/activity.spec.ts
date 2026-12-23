import { expect, test, type Page } from "@playwright/test";

const activity = (page: Page) => page.getByRole("region", { name: "Activity" });
const lines = (page: Page) => activity(page).locator("ul[aria-label='Activity'] > li");
const comments = (page: Page) => page.locator("[data-comment]");
const field = (page: Page) => page.getByRole("textbox", { name: "Write a comment" });

async function openTask(page: Page, title: string, scenario = "demo") {
  await page.goto(`/?scenario=${scenario}`);
  await page.keyboard.press("Control+k");
  await page.keyboard.type(title);
  await page.getByRole("option", { name: title }).first().click();
  await expect(activity(page)).toBeVisible();
}

test("comments and changes stand in the order they happened", async ({ page }) => {
  await openTask(page, "Buy a backup SSD");
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page).first()).toContainText("Created");

  await page.keyboard.press("Shift+C");
  await expect(field(page)).toBeFocused();
  await page.keyboard.type("The shop has **two**");
  await page.keyboard.press("Enter");
  await expect(comments(page)).toHaveCount(1);
  await expect(field(page)).toHaveValue("");
  await page.keyboard.press("Tab");

  await page.getByRole("button", { name: /To do/ }).first().click();
  await page.getByRole("option", { name: "Done" }).click();
  await field(page).fill("ซื้อแล้ว");
  await field(page).press("Enter");
  await expect(lines(page)).toHaveText([/Created/, /The shop has two/, /Status: To do to Done/, /ซื้อแล้ว/]);

  // What is taken back was never there.
  await field(page).blur();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(lines(page)).toHaveText([/Created/, /The shop has two/]);
  await page.keyboard.press("Control+Shift+z");
  await expect(lines(page)).toHaveText([/Created/, /The shop has two/, /Status: To do to Done/]);
});

test("a comment is changed, deleted and put back with the keys alone", async ({ page }) => {
  await openTask(page, "Buy a backup SSD");
  await field(page).fill("Frist");
  await page.keyboard.press("Enter");
  await expect(comments(page)).toHaveCount(1);
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "More for this comment" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Edit" }).press("Enter");
  await expect(page.getByRole("textbox", { name: "Comment", exact: true })).toBeFocused();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("First");
  await page.keyboard.press("Enter");
  await expect(comments(page)).toContainText("First");
  await expect(comments(page)).toContainText("edited");
  await expect(comments(page)).toBeFocused();

  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Move to Trash" }).press("Enter");
  await expect(comments(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Trash", exact: true }).click();
  await expect(page.getByRole("main")).toContainText("Buy a backup SSD");
  await page.getByRole("button", { name: /Put .*back|Restore/ }).first().click();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("Buy a backup SSD");
  await page.getByRole("option", { name: "Buy a backup SSD" }).first().click();
  await expect(comments(page)).toContainText("First");
});

test("a comment is found, and opens its task", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("typed columns");
  await page.getByRole("option", { name: /Write SQLite migrations/ }).click();
  await expect(comments(page).first()).toContainText("Use typed columns");
});

test("the agent's changes say so, and older ones wait behind a button", async ({ page }) => {
  await openTask(page, "Write SQLite migrations");
  await expect(lines(page).filter({ hasText: "Added the subtask “Activity log”" })).toContainText("The agent");
  await expect(lines(page).filter({ hasText: "Status: To do to In progress" })).toContainText("You");

  await openTask(page, "Task 3", "stress");
  await expect(comments(page)).toHaveCount(40);
  await expect(lines(page)).toHaveCount(60);
  await page.getByRole("button", { name: /earlier changes/ }).click();
  await expect(lines(page)).toHaveCount(201);
});

test("half a comment waits, and one that is refused is not lost", async ({ page }) => {
  await openTask(page, "Buy a backup SSD");
  await field(page).fill("Half a");
  await page.getByRole("button", { name: "Docs", exact: true }).click();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("Buy a backup SSD");
  await page.getByRole("option", { name: "Buy a backup SSD" }).first().click();
  await expect(field(page)).toHaveValue("Half a");

  await openTask(page, "Buy a backup SSD", "refuse-write");
  await field(page).fill("Keep me");
  await page.keyboard.press("Enter");
  await expect(activity(page).getByRole("alert")).toContainText("Your comment is still here.");
  await expect(field(page)).toHaveValue("Keep me");
});
