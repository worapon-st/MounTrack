import { expect, test, type Page } from "@playwright/test";
import { audit } from "./audit";

/** Opens a task of the demo project beside its board. */
async function openPanel(page: Page, title = "Write SQLite migrations", scenario = "demo") {
  await page.goto(`/?scenario=${scenario}`);
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "ProjTracker", exact: true }).click();
  await page.locator("[data-task]", { hasText: title }).first().click();
  const panel = page.getByRole("complementary", { name: title });
  await expect(panel).toBeVisible();
  return panel;
}
/** Opens it in a tab of its own. */
async function openPage(page: Page, title = "Write SQLite migrations", scenario = "demo") {
  await openPanel(page, title, scenario);
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("complementary")).toBeHidden();
  return page.getByRole("tabpanel", { name: title });
}
const title = (page: Page) => page.getByRole("textbox", { name: "Title", exact: true });
const steps = (page: Page) => page.getByRole("textbox", { name: "Step", exact: true });

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("the title is edited in place, and saved by Enter or by leaving", async ({ page }) => {
  await openPage(page);
  await page.keyboard.press("F2");
  await expect(title(page)).toBeFocused();
  await page.keyboard.type("Write the  migrations");
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveValue("Write the migrations");
  await expect(title(page)).not.toBeFocused();
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Write the migrations");

  await title(page).fill("Something else");
  await page.keyboard.press("Escape");
  await expect(title(page)).toHaveValue("Write the migrations");

  await title(page).fill("เขียนคู่มือ");
  await page.getByRole("button", { name: "Status: " }).focus();
  await expect(page.getByRole("tab", { selected: true })).toHaveText("เขียนคู่มือ");
});

test("an empty title is refused and the old one stays", async ({ page }) => {
  await openPage(page);
  await title(page).fill("  ");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Give the task a title.");
  await expect(title(page)).toHaveValue("Write SQLite migrations");
});

test("a title that cannot be saved is kept and says why", async ({ page }) => {
  await openPage(page, undefined, "refuse-write");
  await title(page).fill("Not saved");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("The disk is full");
  await expect(title(page)).toHaveValue("Not saved");
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Write SQLite migrations");
});

test("the description saves itself and never loses what was typed", async ({ page }) => {
  const panel = await openPanel(page);
  const text = panel.getByRole("textbox", { name: "Description" });
  await text.fill("First thought");
  // Saved while the field still has the focus, so the undo step is there.
  await page.waitForTimeout(1200);
  await expect(text).toBeFocused();
  await text.press("Control+End");
  await page.keyboard.type(", and more");
  // Leaving through the arrow, before the second save.
  await panel.getByRole("button", { name: "Next task" }).click();
  await page.getByRole("complementary").getByRole("button", { name: "Previous task" }).click();
  await expect(text).toHaveText("First thought, and more");

  // Going away by closing the tab, with the focus still in the text.
  await page.getByRole("complementary").getByRole("button", { name: "Open in a tab" }).click();
  await page.getByRole("textbox", { name: "Description" }).fill("Left in the middle");
  await page.keyboard.press("Control+KeyW");
  await expect(text).toHaveText("Left in the middle");
});

test("a description that cannot be saved stays, also after leaving the task", async ({ page }) => {
  const panel = await openPanel(page, undefined, "refuse-write");
  const text = panel.getByRole("textbox", { name: "Description" });
  await text.fill("Precious");
  await text.blur();
  await expect(panel.getByRole("alert")).toContainText("Your text is still here");
  await panel.getByRole("button", { name: "Next task" }).click();
  await page.getByRole("complementary").getByRole("button", { name: "Previous task" }).click();
  await expect(text).toHaveText("Precious");
});

test("undo brings the old description back", async ({ page }) => {
  const panel = await openPanel(page);
  const text = panel.getByRole("textbox", { name: "Description" });
  await text.fill("Wrong");
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Control+KeyZ");
  await expect(text).toHaveText(/^Follow the tables/);
});

test("the chips change the properties", async ({ page }) => {
  const view = await openPage(page, "Export docs to Markdown");
  const properties = view.getByRole("group", { name: "Properties" });
  await properties.getByRole("button", { name: "Status: " }).click();
  await page.keyboard.type("review");
  await page.keyboard.press("Enter");
  await expect(properties.getByRole("button", { name: "Status: " })).toContainText("Review");
  await expect(properties.getByRole("button", { name: "Status: " })).toBeFocused();
  await properties.getByRole("button", { name: "Time estimate: " }).click();
  await page.keyboard.type("1h30");
  await page.keyboard.press("Enter");
  await expect(properties.getByRole("button", { name: "Time estimate: " })).toContainText("1h 30m");
  // The keys work on this task too.
  await page.keyboard.press("KeyP");
  await page.keyboard.type("urgent");
  await page.keyboard.press("Enter");
  await expect(properties.getByRole("button", { name: "Priority: " })).toContainText("Urgent");
  await page.keyboard.press("KeyT");
  await page.keyboard.type("markdown");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(properties.getByRole("button", { name: "Tags: " })).toContainText("markdown");
});

test("custom fields are set from their rows", async ({ page }) => {
  const view = await openPage(page, "Export docs to Markdown");
  await view.getByRole("button", { name: "Effort: " }).click();
  await page.keyboard.type("Huge");
  await page.keyboard.press("Enter");
  await expect(view.getByRole("button", { name: "Effort: " })).toContainText("Huge");
  await view.getByRole("button", { name: "Source: " }).click();
  await page.keyboard.type("https://example.com/guide");
  await page.keyboard.press("Enter");
  await expect(view.getByRole("button", { name: "Source: " })).toContainText("example.com/guide");
  await expect(view.getByRole("button", { name: "Open example.com/guide" })).toBeVisible();
});

test("subtasks are added, ticked, moved and opened", async ({ page }) => {
  await openPage(page);
  const section = page.getByRole("region", { name: "Subtasks" });
  const rows = section.getByRole("listitem");
  await expect(section.getByRole("heading")).toHaveText("Subtasks 2 of 4");
  await section.getByRole("checkbox", { name: "Done: Activity log" }).click();
  await expect(section.getByRole("heading")).toHaveText("Subtasks 3 of 4");

  await section.getByRole("textbox", { name: "Add a subtask" }).focus();
  await page.keyboard.type("Index due dates");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Test on a copy");
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(6);
  await expect(rows.last()).toContainText("Test on a copy");

  // The arrows walk through the rows. With Ctrl they move one, and it keeps the focus.
  await rows.last().getByRole("button", { name: "Test on a copy", exact: true }).focus();
  await page.keyboard.press("Control+ArrowUp");
  await expect(rows.nth(4)).toContainText("Test on a copy");
  await expect(rows.nth(4).getByRole("button", { name: "Test on a copy", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(rows.nth(3).getByRole("button", { name: "Activity log", exact: true })).toBeFocused();
  await page.keyboard.press("Delete");
  await expect(rows).toHaveCount(5);

  await rows.nth(3).getByRole("button", { name: "Test on a copy", exact: true }).press("Enter");
  await expect(page.getByRole("tab", { selected: true })).toContainText("Test on a copy");
  // One level only, with a way back.
  await expect(page.getByRole("button", { name: "Add a subtask" })).toBeHidden();
  await page.getByRole("navigation", { name: "Where it is" }).getByRole("button", { name: /Write SQLite/ }).click();
  await expect(title(page)).toHaveValue("Write SQLite migrations");
});

test("a row can be dragged to another place", async ({ page }) => {
  await openPage(page);
  const rows = page.getByRole("region", { name: "Subtasks" }).getByRole("listitem");
  await rows.nth(3).hover();
  const [grip, first] = [await rows.nth(3).getByTestId("grip").boundingBox(), await rows.nth(0).boundingBox()];
  if (!grip || !first) throw new Error("The rows are not there.");
  await page.mouse.move(grip.x + 8, grip.y + 20);
  await page.mouse.down();
  await page.mouse.move(grip.x + 8, first.y + 30, { steps: 8 });
  await page.mouse.move(grip.x + 8, first.y + 14, { steps: 3 });
  await page.mouse.up();
  await expect(rows.nth(0)).toContainText("Activity log");
});

test("a checklist is written with the keyboard alone", async ({ page }) => {
  await openPanel(page, "Export docs to Markdown");
  const panel = page.getByRole("complementary");
  await panel.getByRole("button", { name: "Add a checklist" }).focus();
  await page.keyboard.press("Enter");
  for (const text of ["One", "Two", "Three"]) {
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
  }
  await expect(steps(page)).toHaveCount(3);
  const heading = panel.getByRole("region", { name: "Checklist" }).getByRole("heading");
  await expect(heading).toHaveText("Checklist 0 of 3");
  await panel.getByRole("checkbox", { name: "Done: Two" }).press("Space");
  await expect(heading).toHaveText("Checklist 1 of 3");

  // Enter saves and goes to the next one, and after the last to a new one.
  await steps(page).nth(1).fill("Second");
  await page.keyboard.press("Enter");
  await expect(steps(page).nth(2)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("textbox", { name: "Add a step" })).toBeFocused();

  await steps(page).nth(2).focus();
  await page.keyboard.press("Control+ArrowUp");
  await expect(steps(page).nth(1)).toHaveValue("Three");
  await expect(steps(page).nth(1)).toBeFocused();

  // Backspace in an empty one removes it.
  await page.keyboard.press("Control+KeyA");
  await page.keyboard.press("Backspace");
  await expect(steps(page)).toHaveCount(3);
  await page.keyboard.press("Backspace");
  await expect(steps(page)).toHaveCount(2);
  await expect(steps(page).nth(0)).toBeFocused();
  await expect(heading).toHaveText("Checklist 1 of 2");
});

test("a tick that cannot be saved goes back", async ({ page }) => {
  await page.goto("/?scenario=refuse-write");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Electronics bench" }).click();
  await page.locator("[data-task]").first().click();
  const box = page.getByRole("complementary").getByRole("checkbox", { name: "Done: Check the polarity" });
  await box.click();
  await expect(page.getByRole("alert")).toContainText("The disk is full");
  await expect(box).not.toBeChecked();
});

test("the page walks through the tasks in the order of the board", async ({ page }) => {
  const view = await openPage(page);
  await expect(view.getByText("4 of 8")).toBeVisible();
  await page.keyboard.press("KeyJ");
  await expect(title(page)).toHaveValue("Drag and drop on the board");
  await page.getByRole("button", { name: "Previous task" }).click();
  await expect(title(page)).toHaveValue("Write SQLite migrations");
  await page.keyboard.press("ArrowUp");
  await expect(title(page)).toHaveValue("Export docs to Markdown");
  // It stays one tab.
  await expect(page.getByRole("tab")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(title(page)).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(page.getByRole("tab")).toHaveCount(2);
});

test("Escape leaves a field first, then closes the panel", async ({ page }) => {
  const panel = await openPanel(page);
  await panel.getByRole("textbox", { name: "Title" }).click();
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

for (const { name, width, page: whole } of [
  { name: "task", width: 1440, page: true },
  { name: "task-panel", width: 1440, page: false },
  { name: "task-stress", width: 1440, page: true },
  { name: "task-panel-stress-1024", width: 1024, page: false },
]) {
  test(`${name} has no visual faults`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    if (name.includes("stress")) {
      await page.goto("/?scenario=stress");
      const main = page.getByRole("navigation", { name: "Main" });
      if (width < 1200) await main.getByRole("button", { name: "Expand" }).click();
      await main.getByRole("button", { name: /^Everything about moving/ }).nth(1).click();
      if (width < 1200) await main.getByRole("button", { name: "Collapse" }).click();
      await page.locator("[data-task]").first().click();
      if (whole) await page.keyboard.press("Control+Enter");
    } else await (whole ? openPage : openPanel)(page);
    await expect(page.getByRole("textbox", { name: "Description" })).toBeVisible();
    await page.mouse.move(width - 20, 897);
    await page.evaluate(() => document.fonts.ready);
    for (const theme of ["dark", "light"]) {
      await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
      await page.waitForTimeout(150);
      await page.screenshot({ path: `shots/${name}-${theme}.png` });
      expect.soft(await audit(page), theme).toEqual([]);
    }
  });
}
