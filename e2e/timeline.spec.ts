import { expect, test, type Page } from "@playwright/test";
import { addDays, formatDue, formatRange, todayKey } from "../src/lib/calendar";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const today = todayKey();
const DAY = 43;
const row = (page: Page, title: string) => page.locator("[data-task]").filter({ hasText: title });
const bar = (page: Page, title: string) => row(page, title).locator("[data-bar]");
const dates = (page: Page, title: string, from: string, to: string) =>
  expect(bar(page, title)).toHaveAttribute("title", from === to ? formatDue(from, today) : formatRange(from, to, today));

async function open(page: Page) {
  await page.goto("/?scenario=demo");
  await page.getByRole("navigation").getByRole("button", { name: "ProjTracker", exact: true }).click();
  await page.keyboard.press("5");
  await dates(page, "Write SQLite migrations", addDays(today, -2), today);
}

type Point = { x: number; y: number };

async function middle(page: Page, title: string, part = "[data-bar]"): Promise<Point> {
  const box = await row(page, title).locator(part).boundingBox();
  if (!box) throw new Error("not on screen");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function drag(page: Page, from: Point, to: Point, drop = true) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 5, from.y, { steps: 2 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  if (drop) await page.mouse.up();
}

const by = ({ x, y }: Point, days: number) => ({ x: x + days * DAY, y });

test("a dragged bar has its new dates on the board, in the list and in the calendar too", async ({ page }) => {
  await open(page);
  await drag(page, await middle(page, "Write SQLite migrations"), by(await middle(page, "Write SQLite migrations"), 3));
  await dates(page, "Write SQLite migrations", addDays(today, 1), addDays(today, 3));
  // A drag is not a click, so the task did not open.
  await expect(page.getByRole("complementary", { name: "Task" })).toHaveCount(0);
  const label = formatDue(addDays(today, 3), today);
  for (const key of ["2", "3"]) {
    await page.keyboard.press(key);
    await expect(row(page, "Write SQLite migrations")).toContainText(label);
  }
  await page.keyboard.press("4");
  await expect(page.locator(`[data-day="${addDays(today, 3)}"]`)).toContainText("Write SQLite migrations");
  await page.keyboard.press("5");
  await page.keyboard.press("Control+KeyZ");
  await dates(page, "Write SQLite migrations", addDays(today, -2), today);
});

test("the ends of a bar change one date, and it stays at least a day long", async ({ page }) => {
  await open(page);
  const title = "Write SQLite migrations";
  await bar(page, title).hover();
  const end = await middle(page, title, "[data-grip=to]");
  await drag(page, end, by(end, 2));
  await dates(page, title, addDays(today, -2), addDays(today, 2));
  const start = await middle(page, title, "[data-grip=from]");
  await drag(page, start, by(start, 9));
  await dates(page, title, addDays(today, 2), addDays(today, 2));
});

test("Escape puts a dragged bar back", async ({ page }) => {
  await open(page);
  const from = await middle(page, "Write SQLite migrations");
  await drag(page, from, by(from, 3), false);
  await dates(page, "Write SQLite migrations", addDays(today, 1), addDays(today, 3));
  await page.keyboard.press("Escape");
  await dates(page, "Write SQLite migrations", addDays(today, -2), today);
  await page.mouse.up();
  await dates(page, "Write SQLite migrations", addDays(today, -2), today);
});

test("the keys move a task and make it longer or shorter", async ({ page }) => {
  await open(page);
  const title = "Write SQLite migrations";
  await row(page, title).focus();
  await page.keyboard.press("Control+ArrowRight");
  await dates(page, title, addDays(today, -1), addDays(today, 1));
  await page.keyboard.press("Control+Shift+ArrowRight");
  await dates(page, title, addDays(today, -1), addDays(today, 2));
  await page.keyboard.press("Control+Shift+ArrowLeft");
  await page.keyboard.press("Control+ArrowLeft");
  await dates(page, title, addDays(today, -2), today);
  await expect(row(page, title)).toBeFocused();
});

test("a line can be drawn between tasks, but not in a circle", async ({ page }) => {
  await open(page);
  const lines = page.locator("[data-lines] path");
  await expect(lines).toHaveCount(3);
  await bar(page, "Design the command palette").hover();
  await drag(page, await middle(page, "Design the command palette", "[data-link]"), await middle(page, "Export docs to Markdown"));
  await expect(lines).toHaveCount(4);

  // Export waits for the palette, and the palette for the migrations.
  await bar(page, "Export docs to Markdown").hover();
  await drag(page, await middle(page, "Export docs to Markdown", "[data-link]"), await middle(page, "Write SQLite migrations"));
  await expect(
    page.getByText(
      "“Export docs to Markdown” already waits for “Write SQLite migrations” through “Design the command palette”. The other way around too would go in a circle.",
    ),
  ).toBeVisible();
  await expect(lines).toHaveCount(4);

  // Nothing is planned again by itself, but a wrong order shows.
  await expect(page.locator("[data-lines] path[data-early]")).toHaveCount(0);
  await row(page, "Design the command palette").focus();
  for (let day = 0; day < 4; day += 1) await page.keyboard.press("Control+ArrowLeft");
  await expect(page.locator("[data-lines] path[data-early]")).toHaveCount(1);
  await dates(page, "Write SQLite migrations", addDays(today, -2), today);
});

test("dependencies are chosen with the keyboard and removed in the task", async ({ page }) => {
  await open(page);
  await row(page, "Export docs to Markdown").focus();
  await page.keyboard.press("b");
  const dialog = page.getByRole("dialog", { name: "Blocked by" });
  await dialog.getByPlaceholder("Find what has to be done first").fill("drag and");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("option", { name: "Drag and drop on the board" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("[data-lines] path")).toHaveCount(4);
  await page.keyboard.press("Enter");
  const blockers = page.getByRole("list", { name: "Blocked by" });
  await expect(blockers.getByRole("listitem")).toHaveCount(2);
  await blockers.getByRole("listitem").filter({ hasText: "Drag and drop" }).hover();
  await page.getByRole("button", { name: "Remove Drag and drop on the board" }).click();
  await expect(blockers.getByRole("listitem")).toHaveCount(1);
});

test("a task without dates gets them by dragging over its days", async ({ page }) => {
  await open(page);
  const title = "Write SQLite migrations";
  await page.keyboard.press("4");
  await page.getByRole("button", { name: "No date 0" }).click();
  await row(page, title).focus();
  const box = await row(page, title).boundingBox();
  const tray = await page.getByRole("region", { name: "No date" }).boundingBox();
  if (!box || !tray) throw new Error("not on screen");
  await drag(page, { x: box.x + 20, y: box.y + 8 }, { x: tray.x + 80, y: tray.y + 200 });
  await page.keyboard.press("5");
  await expect(bar(page, title)).toHaveCount(0);
  const place = await row(page, title).getByRole("gridcell", { name: "No dates" }).boundingBox();
  const column = await middle(page, "Design the command palette");
  if (!place) throw new Error("not on screen");
  // The palette starts in two days, and half of its bar and half a day further is the day after.
  const from = { x: column.x + DAY / 2, y: place.y + place.height / 2 };
  await drag(page, from, by(from, 1));
  await dates(page, title, addDays(today, 3), addDays(today, 4));
});

test("the zoom keeps the place, and a bar that is out of sight can be found", async ({ page }) => {
  await open(page);
  for (const zoom of ["Week", "Month", "Day"]) {
    await page.getByRole("radio", { name: zoom }).click();
    await expect(bar(page, "Write SQLite migrations")).toBeInViewport();
  }
  await page.keyboard.press("PageDown");
  await page.keyboard.press("PageDown");
  await expect(bar(page, "Write SQLite migrations")).not.toBeInViewport();
  await page.getByRole("button", { name: "Earlier: show the dates of Write SQLite migrations" }).click();
  await expect(bar(page, "Write SQLite migrations")).toBeInViewport();
  await page.keyboard.press("PageUp");
  await page.keyboard.press("PageUp");
  await page.keyboard.press("Home");
  await expect(bar(page, "Write SQLite migrations")).toBeInViewport();
});
