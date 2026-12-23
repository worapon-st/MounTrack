import { expect, test, type Page } from "@playwright/test";

const row = (page: Page, name: string) => page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
const readTitles = (page: Page) => page.locator("[data-task]").evaluateAll((rows) => rows.map((element) => element.querySelector("[title]")?.textContent));

const titles = (page: Page) => expect.poll(() => readTitles(page));

async function openList(page: Page, scenario = "demo", list = "ProjTracker") {
  await page.goto(`/?scenario=${scenario}`);
  await page.getByRole("button", { name: list, exact: true }).first().click();
  await page.keyboard.press("3");
  await expect(page.getByRole("grid", { name: "Tasks" })).toBeVisible();
}

test("a value changes where it stands", async ({ page }) => {
  await openList(page);
  await page.getByRole("button", { name: "Priority of Export docs to Markdown" }).click();
  await page.keyboard.type("urg");
  await page.keyboard.press("Enter");
  await expect(row(page, "Export docs to Markdown").getByRole("img", { name: "Urgent" })).toBeVisible();

  await page.getByRole("button", { name: "Status of Export docs to Markdown" }).click();
  await page.getByRole("option", { name: "Done" }).click();
  await expect.poll(async () => (await readTitles(page)).slice(-3)).toContain("Export docs to Markdown");
  await expect(page.getByRole("complementary")).toBeHidden();
});

test("F2 changes a title in its row, and Escape keeps the old one", async ({ page }) => {
  await openList(page);
  await page.keyboard.press("j");
  await page.keyboard.press("F2");
  await page.keyboard.type("Palette");
  await page.keyboard.press("Enter");
  await expect(row(page, "Palette")).toBeFocused();
  await page.keyboard.press("F2");
  await page.keyboard.type("Never");
  await page.keyboard.press("Escape");
  await expect(row(page, "Palette")).toBeFocused();
  await expect(page.getByText("Never")).toBeHidden();
});

test("adds tasks to a section one after another", async ({ page }) => {
  await openList(page);
  await page.getByRole("button", { name: "Add a task to Review" }).click();
  for (const title of ["First", "Second"]) {
    await page.keyboard.type(title);
    await page.keyboard.press("Enter");
  }
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readTitles(page)).slice(5)).toEqual([
    "Choose the doc editor",
    "First",
    "Second",
    "Set up the Tauri project",
    "Write the product spec",
  ]);
});

test("a refused task keeps what was typed", async ({ page }) => {
  await openList(page, "refuse-write");
  await page.getByRole("button", { name: "Add a task to Review" }).click();
  await page.keyboard.type("First");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("The disk is full");
  await expect(page.getByLabel("New task in Review")).toHaveValue("First");
});

test("selected tasks change together, and one Undo takes it back", async ({ page }) => {
  await openList(page);
  await page.keyboard.press("j");
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Shift+ArrowDown");
  const bar = page.getByRole("toolbar", { name: "Selected tasks" });
  await expect(bar).toContainText("3 selected");
  await bar.getByRole("button", { name: "Status" }).click();
  await page.keyboard.type("review");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Review 4", exact: false }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar).toBeHidden();
  await page.keyboard.press("Control+z");
  await expect(page.getByRole("status").filter({ hasText: "Undid changing 3 tasks." })).toBeVisible();
  await expect(page.getByRole("button", { name: "To do 3", exact: false }).first()).toBeVisible();
});

test("Ctrl and an arrow move a task through its section and into the next", async ({ page }) => {
  await openList(page);
  await page.keyboard.press("j");
  await page.keyboard.press("Control+ArrowDown");
  await expect.poll(async () => (await readTitles(page)).slice(0, 2)).toEqual(["เขียนคู่มือการสำรองข้อมูล", "Design the command palette"]);
  await page.keyboard.press("Control+ArrowRight");
  await expect.poll(async () => (await readTitles(page)).slice(2, 5)).toEqual(["Write SQLite migrations", "Design the command palette", "Drag and drop on the board"]);
  await expect(row(page, "Design the command palette")).toBeFocused();
});

test("a column sorts both ways, then goes back to my order", async ({ page }) => {
  await openList(page);
  const due = page.getByRole("columnheader", { name: "Due date" });
  const before = await readTitles(page);
  await due.getByRole("button").click();
  await expect(due).toHaveAttribute("aria-sort", "ascending");
  await due.getByRole("button").click();
  await expect.poll(async () => (await readTitles(page)).slice(0, 3)).toEqual(["Export docs to Markdown", "เขียนคู่มือการสำรองข้อมูล", "Design the command palette"]);
  await due.getByRole("button").click();
  await titles(page).toEqual(before);
});

test("deleting moves the focus to the next task", async ({ page }) => {
  await openList(page);
  await page.keyboard.press("j");
  await page.keyboard.press("Delete");
  await expect(page.getByText("Moved “Design the command palette” to the Trash.")).toBeVisible();
  await page.keyboard.press("j");
  await expect(row(page, "Export docs to Markdown")).toBeFocused();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row(page, "Design the command palette")).toBeVisible();
});

test("draws only the rows in sight, and the keys reach the others", async ({ page }) => {
  await openList(page, "stress", "Many tasks");
  expect(await page.locator("[data-task]").count()).toBeLessThan(40);
  for (let i = 0; i < 30; i++) await page.keyboard.press("j");
  await expect(page.locator("[data-task]:focus")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("k");
  await expect(page.locator("[data-task]:focus")).toBeInViewport({ ratio: 1 });
});

test("a section folds, and the keys skip it", async ({ page }) => {
  await openList(page);
  await page.getByRole("button", { name: "To do 3", exact: false }).first().click();
  await page.locator("body").press("j");
  await expect(row(page, "Write SQLite migrations")).toBeFocused();
});
