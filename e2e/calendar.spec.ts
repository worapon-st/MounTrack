import { expect, test, type Page } from "@playwright/test";
import { addDays, addMonths, formatDue, formatFullDay, formatMonth, todayKey } from "../src/lib/calendar";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const today = todayKey();
const on = (page: Page, day: string) => page.locator(`[data-day="${day}"]`);
const task = (page: Page, title: string) => page.locator("[data-task]").filter({ hasText: title });

async function open(page: Page, scenario = "demo", place = "ProjTracker") {
  await page.goto(`/?scenario=${scenario}`);
  await page.getByRole("navigation").getByRole("button", { name: place, exact: true }).click();
  await page.keyboard.press("4");
  await expect(page.getByRole("heading", { name: formatMonth(today) })).toBeVisible();
}

async function drag(page: Page, title: string, to: ReturnType<typeof on>) {
  const from = await task(page, title).boundingBox();
  const goal = await to.boundingBox();
  if (!from || !goal) throw new Error("not on screen");
  await page.mouse.move(from.x + 20, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 32, from.y + 16, { steps: 3 });
  await page.mouse.move(goal.x + goal.width / 2, goal.y + goal.height / 2, { steps: 6 });
  await page.mouse.up();
}

/** A day of this month that is not near the tasks of the demo data. */
const free = addDays(`${today.slice(0, 8)}01`, today.slice(8) > "15" ? 5 : 24);

test("a task dragged to another day has that date on the board and in the list too", async ({ page }) => {
  await open(page);
  await expect(on(page, today)).toContainText("Write SQLite migrations");
  await drag(page, "Write SQLite migrations", on(page, free));
  await expect(on(page, free)).toContainText("Write SQLite migrations");
  await expect(task(page, "Write SQLite migrations")).toBeFocused();
  const label = formatDue(free, today);
  await page.keyboard.press("2");
  await expect(task(page, "Write SQLite migrations")).toContainText(label);
  await page.keyboard.press("3");
  await expect(task(page, "Write SQLite migrations")).toContainText(label);
  await page.keyboard.press("4");
  await page.keyboard.press("Control+KeyZ");
  await expect(on(page, today)).toContainText("Write SQLite migrations");
});

test("the keys move a task by a day or a week, and the calendar goes along", async ({ page }) => {
  await open(page);
  await task(page, "Write SQLite migrations").focus();
  await page.keyboard.press("Control+ArrowRight");
  await expect(on(page, addDays(today, 1))).toContainText("Write SQLite migrations");
  for (let week = 1; week <= 6; week += 1) {
    await page.keyboard.press("Control+ArrowDown");
    await expect(on(page, addDays(today, 1 + 7 * week))).toContainText("Write SQLite migrations");
    await expect(task(page, "Write SQLite migrations")).toBeFocused();
  }
  await page.keyboard.press("Home");
  await expect(page.getByRole("heading", { name: formatMonth(today) })).toBeVisible();
  await page.keyboard.press("PageDown");
  await expect(page.getByRole("heading", { name: formatMonth(addMonths(today, 1)) })).toBeVisible();
});

test("tasks without a date wait beside the calendar, and go back there", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "No date 0" }).click();
  const tray = page.getByRole("region", { name: "No date" });
  await drag(page, "Write SQLite migrations", tray);
  await expect(tray).toContainText("Write SQLite migrations");
  await expect(on(page, today)).not.toContainText("Write SQLite migrations");
  await drag(page, "Write SQLite migrations", on(page, free));
  await expect(on(page, free)).toContainText("Write SQLite migrations");
  await expect(tray).toContainText("Every task has a date");
});

test("several selected tasks move together and stay as far apart", async ({ page }) => {
  await open(page);
  await task(page, "Write SQLite migrations").click({ modifiers: ["Control"] });
  await task(page, "Drag and drop on the board").click({ modifiers: ["Control"] });
  await expect(page.getByText("2 selected")).toBeVisible();
  await task(page, "Write SQLite migrations").focus();
  await page.keyboard.press("Control+ArrowDown");
  await expect(on(page, addDays(today, 7))).toContainText("Write SQLite migrations");
  await expect(on(page, addDays(today, 6))).toContainText("Drag and drop on the board");
});

test("a double-click on a day makes a task there, and a full day opens its week", async ({ page }) => {
  await open(page);
  await on(page, free).dblclick({ position: { x: 60, y: 70 } });
  await expect(page.getByRole("dialog", { name: "New task" })).toContainText(formatDue(free, today));
  for (let index = 1; index <= 8; index += 1) {
    await page.keyboard.type(`Task ${index}`);
    await page.keyboard.press("Control+Enter");
    await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("");
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: `${formatFullDay(free)}, 8 tasks` })).toBeVisible();
  await on(page, free)
    .getByRole("button", { name: /^\d more$/ })
    .click();
  await expect(page.locator("[data-day]")).toHaveCount(7);
  await expect(on(page, free).locator("[data-task]")).toHaveCount(8);
  await page.keyboard.press("PageUp");
  await expect(on(page, addDays(free, -7))).toBeVisible();
});
