import { expect, test } from "@playwright/test";

test("Today lists what is due or late, the most urgent first, and works with the keys", async ({ page }) => {
  await page.goto("/?scenario=demo");
  const rows = page.getByRole("grid", { name: "Do today" }).getByRole("row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Write SQLite migrations");
  await expect(rows.nth(1)).toContainText("Drag and drop on the board");
  await expect(rows.nth(1)).toContainText("Yesterday");
  await expect(rows.nth(2)).toContainText("Choose the doc editor");
  await expect(page.getByRole("button", { name: /^Backed up/ })).toBeVisible();

  await page.keyboard.press("j");
  await expect(rows.nth(0)).toBeFocused();
  await page.keyboard.press("s");
  await page.keyboard.type("done");
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Today, 2" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Drag and drop on the board" })).toBeVisible();
});

test("a task made here is due today", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("region", { name: "Do today" }).getByRole("button", { name: "New task" }).click();
  await page.keyboard.type("Call the bank");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("grid", { name: "Do today" }).getByRole("row", { name: /Call the bank/ })).toContainText("Today");
});

test("with nothing due it says what to do next", async ({ page }) => {
  await page.goto("/?scenario=space");
  await page.getByRole("button", { name: "Create your first list" }).click();
  await page.keyboard.type("Errands");
  await page.keyboard.press("Enter");
  await page.getByRole("tab", { name: "Today" }).click();
  await page.getByRole("button", { name: "New task for today" }).click();
  await page.keyboard.type("Buy bread");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("grid", { name: "Do today" }).getByRole("row")).toHaveCount(1);
});
