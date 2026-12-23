import { expect, test, type Page } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });

async function openChores(page: Page) {
  await page.goto("/?scenario=demo");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Chores", exact: true }).click();
  await page.keyboard.press("3");
}
const rows = (page: Page, title: string) => page.locator("[data-task]", { hasText: title });

test("finishing a repeating task makes the next one, once", async ({ page }) => {
  await openChores(page);
  await expect(rows(page, "Water the plants")).toHaveCount(1);
  await expect(rows(page, "Water the plants")).toContainText("repeats");
  await page.keyboard.press("j");
  await page.keyboard.press("s");
  await page.keyboard.type("done");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "The next “Water the plants” is due" })).toBeVisible();
  await expect(rows(page, "Water the plants")).toHaveCount(2);

  await page.keyboard.press("Control+KeyZ");
  await expect(rows(page, "Water the plants")).toHaveCount(1);
  await page.keyboard.press("Control+Shift+KeyZ");
  await expect(rows(page, "Water the plants")).toHaveCount(2);
});

test("a rule is chosen with the keys, shown on the task, and can be stopped", async ({ page }) => {
  await openChores(page);
  await page.keyboard.press("j");
  await page.keyboard.press("r");
  const dialog = page.getByRole("dialog", { name: "Repeat" });
  await expect(dialog.getByRole("textbox", { name: "How many" })).toHaveValue("3");
  await page.keyboard.type("0");
  await expect(dialog.getByRole("alert")).toHaveText("Repeat every 1 to 999.");
  await expect(dialog.getByRole("button", { name: "Repeat", exact: true })).toBeDisabled();
  await dialog.getByRole("textbox", { name: "How many" }).fill("2");
  await dialog.getByRole("combobox", { name: "Unit" }).selectOption("month");
  await dialog.getByRole("textbox", { name: "Day of the month" }).fill("31");
  await expect(dialog).toContainText("A shorter month uses its last day.");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();

  await page.keyboard.press("Control+Enter");
  const chip = page.getByRole("button", { name: "Repeat: Every 2 months on day 31" });
  await chip.click();
  await page.getByRole("button", { name: "Stop repeating" }).click();
  await expect(page.getByRole("button", { name: "Repeat: Repeat" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Due date: / })).not.toHaveText("Due date: Due date");
});

test("a task without a date gets the first day of its rule", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Reading list", exact: true }).click();
  await page.keyboard.press("3");
  await rows(page, "Everyday Things").click();
  const panel = page.getByRole("complementary");
  await panel.getByRole("button", { name: "Repeat: Repeat" }).click();
  await page.getByRole("button", { name: "Daily" }).click();
  await expect(panel.getByRole("button", { name: "Repeat: Every day" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Due date: Today" })).toBeVisible();
});
