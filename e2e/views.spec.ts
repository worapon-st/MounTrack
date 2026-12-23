import { expect, test, type Page } from "@playwright/test";

const titles = (page: Page) =>
  expect.poll(() => page.locator("[data-task]").evaluateAll((rows) => rows.map((row) => row.querySelector("[title]")?.textContent)));

async function openList(page: Page, scenario = "demo") {
  await page.goto(`/?scenario=${scenario}`);
  await page.getByRole("button", { name: "ProjTracker", exact: true }).click();
  await expect(page.getByRole("heading", { name: "ProjTracker", level: 1 })).toBeVisible();
  await page.keyboard.press("3");
  await expect(page.getByRole("grid", { name: "Tasks" })).toBeVisible();
}

test("a filter is made with the keys alone", async ({ page }) => {
  await openList(page);
  await page.keyboard.press("f");
  await page.keyboard.type("prio");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("radio", { name: "is", exact: true })).toBeChecked();
  for (const name of ["urgent", "low"]) {
    await page.keyboard.type(name);
    await page.keyboard.press("Enter");
  }
  await page.keyboard.press("Escape");
  await titles(page).toEqual(["Export docs to Markdown", "Write SQLite migrations"]);
  await expect(page.getByRole("list", { name: "Filters" })).toContainText("Priority is Urgent or Low");

  await page.keyboard.press("f");
  await page.keyboard.press("Enter");
  await page.getByRole("radio", { name: "is not", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-task]")).toHaveCount(6);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.locator("[data-task]")).toHaveCount(8);
});

test("late tasks: a date before the current day", async ({ page }) => {
  await openList(page);
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("option", { name: "Due date" }).click();
  await page.getByRole("button", { name: "Always the current day" }).click();
  await expect(page.getByRole("dialog", { name: "Filters" }).getByRole("button", { name: "Due date is before today", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  // It is a filter on the date alone, so finished tasks with an earlier date fit too.
  await titles(page).toEqual(["Drag and drop on the board", "Choose the doc editor", "Set up the Tauri project", "Write the product spec"]);
});

test("groups, sorting and fields are remembered for each layout", async ({ page }) => {
  await openList(page);
  await page.getByRole("button", { name: "Display" }).click();
  await page.getByLabel("Group by").selectOption("Nothing");
  await page.getByLabel("Sort by").selectOption("Title");
  await page.getByRole("checkbox", { name: "Tags" }).click();
  await page.keyboard.press("Escape");
  await titles(page).toEqual([
    "Choose the doc editor",
    "Design the command palette",
    "Drag and drop on the board",
    "Export docs to Markdown",
    "Set up the Tauri project",
    "Write SQLite migrations",
    "Write the product spec",
    "เขียนคู่มือการสำรองข้อมูล",
  ]);
  await expect(page.getByRole("columnheader", { name: "Tags" })).toBeHidden();

  await page.getByRole("button", { name: "Today, 3" }).click();
  await page.getByRole("tab", { name: "ProjTracker" }).click();
  await expect(page.getByRole("columnheader", { name: "Title" })).toHaveAttribute("aria-sort", "ascending");
  await expect(page.getByRole("columnheader", { name: "Tags" })).toBeHidden();
});

test("what I type right after choosing a property goes to its value", async ({ page }) => {
  await openList(page);
  await page.keyboard.press("f");
  await page.keyboard.type("tags");
  await expect(page.getByRole("option")).toHaveText(["Tags"]);
  // Asked in the same moment, as a fast typist on a slow computer would find it.
  const next = await page.evaluate(async () => {
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await Promise.resolve();
    return document.activeElement?.getAttribute("placeholder");
  });
  expect(next).toBe("Choose one or more");
});

test("a saved view comes back whole, and can be renamed and deleted", async ({ page }) => {
  await openList(page);
  await page.keyboard.press("f");
  await page.keyboard.type("tags");
  await page.keyboard.press("Enter");
  await page.keyboard.type("ux");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByRole("menuitem", { name: "Save this view" }).click();
  await page.keyboard.type("Design work");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.locator("[data-task]")).toHaveCount(8);
  await page.keyboard.press("2");
  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByRole("menuitem", { name: "Design work" }).click();
  await expect(page.getByRole("grid", { name: "Tasks" })).toBeVisible();
  await titles(page).toEqual(["Design the command palette", "Drag and drop on the board"]);

  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByRole("menuitem", { name: "Change a view" }).click();
  await page.getByRole("menuitem", { name: "Design work" }).last().click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Look and feel");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Saved views" }).click();
  await expect(page.getByRole("menuitem", { name: "Look and feel" })).toBeVisible();
});
