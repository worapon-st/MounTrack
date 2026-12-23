import { expect, test, type Page } from "@playwright/test";
import { addDays, formatDue, todayKey } from "../src/lib/calendar";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const today = todayKey();
const panel = (page: Page) => page.getByRole("region", { name: "Progress" });
const part = (page: Page, name: string) => panel(page).getByRole("listitem").filter({ hasText: name });

test.beforeEach(async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("navigation").getByRole("button", { name: "ProjTracker", exact: true }).click();
  await page.keyboard.press("1");
  await expect(panel(page)).toContainText("Today: 8 in scope, 5 started, 2 completed.");
});

test("the numbers, the forecast and the parts follow what happens to the tasks", async ({ page }) => {
  await expect(panel(page)).toContainText(`The dotted line follows the due dates and ends on ${formatDue(addDays(today, 9), today)}.`);
  await expect(part(page, "database")).toContainText("0 of 1");
  await page.keyboard.press("3");
  await page.locator("[data-task]").filter({ hasText: "Write SQLite migrations" }).focus();
  await page.keyboard.press("s");
  await page.getByRole("option", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator("[data-task]").filter({ hasText: "Export docs to Markdown" }).focus();
  await page.keyboard.press("Delete");
  await page.keyboard.press("1");
  await expect(panel(page)).toContainText("Today: 7 in scope, 5 started, 3 completed.");
  await expect(panel(page)).toContainText(`ends on ${formatDue(addDays(today, 6), today)}.`);
  await expect(part(page, "database")).toContainText("1 of 1");
  await panel(page).getByRole("radio", { name: "Priority" }).click();
  await expect(part(page, "Urgent")).toContainText("1 of 1");
});

test("the arrow keys and the mouse tell about other days", async ({ page }) => {
  const chart = panel(page).getByRole("slider");
  await chart.focus();
  await page.keyboard.press("ArrowRight");
  await expect(panel(page)).toContainText("Tomorrow: 5 of 8 completed, if all goes to plan.");
  await page.keyboard.press("Home");
  await expect(panel(page)).toContainText(`${formatDue(addDays(today, -8), today)}: 3 in scope, 1 started, 0 completed.`);
  await page.keyboard.press("Tab");
  await expect(panel(page)).toContainText("Today: 8 in scope");
  const box = await chart.boundingBox();
  if (!box) throw new Error("not on screen");
  await page.mouse.move(box.x + box.width - 1, box.y + 40);
  await expect(panel(page)).toContainText(`${formatDue(addDays(today, 12), today)}: 8 of 8 completed`);
});

test("the panel stays hidden until I ask for it", async ({ page }) => {
  await page.getByRole("button", { name: "Hide progress" }).click();
  await expect(panel(page)).toHaveCount(0);
  await page.keyboard.press("3");
  await page.keyboard.press("1");
  await expect(panel(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Show progress" }).click();
  await expect(panel(page)).toBeVisible();
});
