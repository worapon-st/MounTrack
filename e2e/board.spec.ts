import { expect, test, type Locator, type Page } from "@playwright/test";
import { audit } from "./audit";

test.use({ contextOptions: { reducedMotion: "reduce" } });

async function openBoard(page: Page, list = "ProjTracker", scenario = "demo") {
  await page.goto(`/?scenario=${scenario}`);
  await page.getByRole("navigation").getByRole("button", { name: list, exact: true }).click();
  await expect(column(page, "Done").or(page.getByRole("heading", { level: 2 })).first()).toBeVisible();
}
const column = (page: Page, name: string) => page.getByRole("region", { name });
const card = (page: Page, title: string) => page.locator("[data-task]", { hasText: title });
/** The titles in a column, top to bottom on screen. */
const titles = (page: Page, name: string) =>
  column(page, name)
    .locator("[data-task]")
    .evaluateAll((cards) =>
      cards
        .map((element) => ({ top: element.getBoundingClientRect().top, title: element.querySelector("p")?.textContent }))
        .sort((a, b) => a.top - b.top)
        .map(({ title }) => title),
    );
const order = (page: Page, name: string) => ({
  toBe: (...expected: string[]) => expect.poll(() => titles(page, name)).toEqual(expected),
});

/** Picks a card up and holds it over the upper or the lower half of another place. */
async function drag(page: Page, from: Locator, to: Locator, half: "upper" | "lower") {
  const start = await from.boundingBox();
  const end = await to.boundingBox();
  if (!start || !end) throw new Error("Nothing to drag.");
  await page.mouse.move(start.x + 90, start.y + 15);
  await page.mouse.down();
  await page.mouse.move(start.x + 100, start.y + 25, { steps: 3 });
  await page.mouse.move(end.x + 90, end.y + end.height * (half === "upper" ? 0.2 : 0.8), { steps: 6 });
}

test("drags a card to a place in another column, and Undo puts it back", async ({ page }) => {
  await openBoard(page);
  const place = await card(page, "Drag and drop").boundingBox();
  await drag(page, card(page, "Export docs"), card(page, "Drag and drop"), "upper");
  await expect(page.locator("[data-drop-line]")).toBeVisible();
  // The card hangs from the point where it was picked up, 15px below its top.
  const held = await page.locator(".cursor-grabbing").boundingBox();
  expect(Math.abs((held?.y ?? 0) + 15 - ((place?.y ?? 0) + (place?.height ?? 0) * 0.2))).toBeLessThan(3);
  await page.mouse.up();
  await order(page, "In progress").toBe("Write SQLite migrations", "Export docs to Markdown", "Drag and drop on the board");
  await order(page, "To do").toBe("Design the command palette", "เขียนคู่มือการสำรองข้อมูล");
  await expect(card(page, "Export docs")).toBeFocused();
  await expect(page.getByRole("complementary")).toBeHidden();

  await page.keyboard.press("Control+KeyZ");
  await order(page, "To do").toBe("Design the command palette", "เขียนคู่มือการสำรองข้อมูล", "Export docs to Markdown");
});

test("drags within a column, and the order is still there after going away", async ({ page }) => {
  await openBoard(page);
  await drag(page, card(page, "Export docs"), card(page, "Design the command"), "upper");
  await page.mouse.up();
  const expected = ["Export docs to Markdown", "Design the command palette", "เขียนคู่มือการสำรองข้อมูล"];
  await order(page, "To do").toBe(...expected);
  await drag(page, card(page, "Export docs"), card(page, "Design the command"), "lower");
  await page.mouse.up();
  await order(page, "To do").toBe("Design the command palette", "Export docs to Markdown", "เขียนคู่มือการสำรองข้อมูล");

  await page.getByRole("tab", { name: "Today" }).click();
  await page.getByRole("tab", { name: "ProjTracker" }).click();
  await order(page, "To do").toBe("Design the command palette", "Export docs to Markdown", "เขียนคู่มือการสำรองข้อมูล");
});

test("drops into the empty part of a column, below its last card", async ({ page }) => {
  await openBoard(page);
  await drag(page, card(page, "Design the command"), column(page, "Review"), "lower");
  await page.mouse.up();
  await order(page, "Review").toBe("Choose the doc editor", "Design the command palette");
});

test("Escape, a drop outside and a drop in place change nothing", async ({ page }) => {
  await openBoard(page);
  const before = ["Design the command palette", "เขียนคู่มือการสำรองข้อมูล", "Export docs to Markdown"];
  await card(page, "Design the command").click();
  await expect(page.getByRole("complementary")).toBeVisible();
  await drag(page, card(page, "Export docs"), card(page, "Drag and drop"), "upper");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-drop-line]")).toBeHidden();
  await page.mouse.up();
  await order(page, "To do").toBe(...before);
  // Escape was for the drag, so the panel is still open.
  await expect(page.getByRole("complementary")).toBeVisible();

  await drag(page, card(page, "Export docs"), page.getByRole("tab", { name: "Today" }), "upper");
  await page.mouse.up();
  await drag(page, card(page, "Export docs"), card(page, "Export docs"), "upper");
  await expect(page.locator("[data-drop-line]")).toBeHidden();
  await page.mouse.up();
  await order(page, "To do").toBe(...before);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+KeyZ");
  await expect(page.getByText("Nothing to undo.")).toBeVisible();
});

test("drags all selected cards together", async ({ page }) => {
  await openBoard(page);
  await card(page, "Design the command").click({ modifiers: ["Control"] });
  await card(page, "Drag and drop").click({ modifiers: ["Control"] });
  await drag(page, card(page, "Design the command"), card(page, "Choose the doc editor"), "lower");
  await expect(page.locator(".cursor-grabbing").getByText("2", { exact: true })).toBeVisible();
  await page.mouse.up();
  await order(page, "Review").toBe("Choose the doc editor", "Design the command palette", "Drag and drop on the board");
  await order(page, "In progress").toBe("Write SQLite migrations");
});

test("the arrow keys walk the board and Ctrl moves the card", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("KeyJ");
  await expect(card(page, "Design the command")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(card(page, "Write SQLite")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(card(page, "Drag and drop")).toBeFocused();
  await page.keyboard.press("Control+ArrowUp");
  await order(page, "In progress").toBe("Drag and drop on the board", "Write SQLite migrations");
  await page.keyboard.press("Control+ArrowRight");
  await order(page, "Review").toBe("Drag and drop on the board", "Choose the doc editor");
  await expect(card(page, "Drag and drop")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("complementary", { name: "Drag and drop on the board" })).toBeVisible();
});

test("the status ring changes the status without opening the task", async ({ page }) => {
  await openBoard(page);
  await card(page, "Export docs").getByRole("button", { name: "Status: To do" }).click();
  await page.getByRole("option", { name: "Review" }).click();
  await order(page, "Review").toBe("Export docs to Markdown", "Choose the doc editor");
  await expect(page.getByRole("complementary")).toBeHidden();
});

test("a right click acts on the selection, or on the card under it", async ({ page }) => {
  await openBoard(page);
  await card(page, "Export docs").click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await card(page, "Export docs").click({ modifiers: ["Control"] });
  await card(page, "Design the command").click({ modifiers: ["Control"] });
  await card(page, "Export docs").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move 2 tasks to Trash" }).click();
  await order(page, "To do").toBe("เขียนคู่มือการสำรองข้อมูล");
});

test("adds one task after another at the end of a column", async ({ page }) => {
  await openBoard(page);
  await column(page, "Review").getByRole("button", { name: "Add task" }).click();
  const field = page.getByRole("textbox", { name: "New task in Review" });
  await field.fill("First");
  await field.press("Enter");
  await expect(field).toHaveValue("");
  await page.keyboard.type("Second, with c s p");
  await page.keyboard.press("Enter");
  await order(page, "Review").toBe("Choose the doc editor", "First", "Second, with c s p");
  await page.keyboard.press("Escape");
  await expect(field).toBeHidden();
  await expect(column(page, "Review").getByRole("button", { name: "Add task" })).toBeFocused();
});

test("keeps the title when a new task is refused", async ({ page }) => {
  await openBoard(page, "ProjTracker", "refuse-write");
  await column(page, "To do").getByRole("button", { name: "Add task" }).click();
  await page.keyboard.type("Buy a disk");
  await page.keyboard.press("Enter");
  await expect(column(page, "To do").getByRole("alert")).toContainText("The disk is full");
  await expect(page.getByRole("textbox", { name: "New task in To do" })).toHaveValue("Buy a disk");
});

test("in a sorted board only the column changes", async ({ page }) => {
  await openBoard(page, "ProjTracker", "views");
  await order(page, "In progress").toBe("Drag and drop on the board", "Write SQLite migrations");
  await drag(page, card(page, "Export docs"), card(page, "Drag and drop"), "upper");
  await expect(page.getByText("Sorted by due date, so it finds its own place.")).toBeVisible();
  await expect(page.locator("[data-drop-line]")).toBeHidden();
  await page.mouse.up();
  await order(page, "In progress").toBe("Drag and drop on the board", "Write SQLite migrations", "Export docs to Markdown");
});

test("says when the filter hides everything, and clears it", async ({ page }) => {
  await openBoard(page, "Electronics bench", "views");
  await page.getByRole("button", { name: "Clear the filter" }).click();
  await order(page, "In progress").toBe("Solder the bench power supply");
});

test("a space without a list offers to make one", async ({ page }) => {
  await page.goto("/?scenario=space");
  await page.getByRole("navigation").getByRole("button", { name: "Personal", exact: true }).click();
  await page.keyboard.press("Digit2");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.keyboard.type("Chores");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await expect(column(page, "To do")).toBeVisible();
});

test("draws only the cards on screen and scrolls the column while dragging", async ({ page }) => {
  await openBoard(page, "Many tasks", "stress");
  await expect(column(page, "To do")).toContainText("150");
  expect(await page.locator("[data-task]").count()).toBeLessThan(80);
  const scroller = column(page, "In progress").locator(".overflow-y-auto");
  await drag(page, card(page, "Task 5"), card(page, "Task 10"), "upper");
  const box = await scroller.boundingBox();
  if (!box) throw new Error("No column.");
  await page.mouse.move(box.x + 90, box.y + box.height - 12, { steps: 4 });
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(1200);
  await page.mouse.move(box.x + 90, box.y + box.height / 2, { steps: 4 });
  await expect(page.locator("[data-drop-line]")).toBeVisible();
  await page.mouse.up();
  await expect(column(page, "In progress").locator("[data-task]", { hasText: /^Task 5$|^Task 5\D/ })).toBeFocused();
});

test("the keys scroll a long column", async ({ page }) => {
  await openBoard(page, "Many tasks", "stress");
  await page.keyboard.press("KeyJ");
  for (let i = 0; i < 27; i++) await page.keyboard.press("ArrowDown");
  await expect(card(page, "Task 109")).toBeFocused();
  await expect(card(page, "Task 109")).toBeInViewport({ ratio: 1 });
  // Coming back to the tab finds the same card.
  await page.getByRole("tab", { name: "Today" }).click();
  await page.getByRole("tab", { name: "Many tasks" }).click();
  await expect(card(page, "Task 109")).toBeInViewport({ ratio: 1 });
  // The arrows still belong to the tab that was clicked, so K goes back into the board first.
  await page.keyboard.press("KeyK");
  await page.keyboard.press("ArrowRight");
  await expect(column(page, "In progress").locator("[data-task]:focus")).toBeInViewport({ ratio: 1 });
});

for (const [name, scenario, list, width] of [
  ["board", "demo", "ProjTracker", 1440],
  ["board-stress", "stress", "Many tasks", 1440],
  ["board-1024", "stress", "Many tasks", 1024],
] as const) {
  test(`${name} has no visual faults`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openBoard(page, list, scenario);
    await page.setViewportSize({ width, height: 900 });
    if (width === 1024) await card(page, "Task 5").click();
    await page.mouse.move(width - 20, 897);
    for (const theme of ["dark", "light"]) {
      await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
      await page.waitForTimeout(150);
      await page.screenshot({ path: `shots/${name}-${theme}.png` });
      expect.soft(await audit(page), theme).toEqual([]);
    }
  });
}
