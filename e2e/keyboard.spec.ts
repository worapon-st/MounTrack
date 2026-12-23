import { expect, test, type Page } from "@playwright/test";

/** What each column of the board holds, by the name of the column. */
const board = (page: Page) =>
  expect.poll(() =>
    page.locator("[data-column]").evaluateAll((columns) =>
      columns.map((column) =>
        [...column.querySelectorAll("[data-task]")]
          .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
          .map((card) => card.querySelector("p")?.textContent),
      ),
    ),
  );

/** SPEC section 7: everything can be done without a mouse. Nothing here clicks. */
test("a project is managed from start to end with the keyboard alone", async ({ page }) => {
  test.slow();
  const { keyboard } = page;
  const press = async (...keys: string[]) => {
    for (const key of keys) await keyboard.press(key);
  };
  const find = async (text: string) => {
    await press("Control+k");
    await expect(page.getByRole("combobox")).toBeFocused();
    await keyboard.type(text);
    await press("Enter");
  };
  const answer = async (dialog: string, text: string) => {
    await expect(page.getByRole("dialog", { name: dialog })).toBeVisible();
    await keyboard.type(text);
    await press("Enter");
    await expect(page.getByRole("dialog", { name: dialog })).toBeHidden();
  };
  /** Picks something for the task in focus, by its key and a few letters. */
  const pick = async (key: string, text: string) => {
    await press(key);
    await expect(page.getByRole("dialog")).toBeVisible();
    await keyboard.type(text);
    await press("Enter");
    await expect(page.getByRole("dialog")).toBeHidden();
  };

  await page.goto("/?scenario=empty");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await test.step("a space, a list and its tasks", async () => {
    await find("create space");
    await answer("New space", "Home");
    await expect(page.getByRole("tab", { selected: true })).toHaveText("Home");
    await find("create list");
    await answer("New list", "Garden");
    await expect(page.getByRole("tab", { selected: true })).toHaveText("Garden");
    for (const title of ["Dig", "Sow", "Water", "Weed"]) {
      await press("c");
      await answer("New task", title);
    }
    await board(page).toEqual([["Dig", "Sow", "Water", "Weed"], [], [], []]);
  });

  await test.step("move around, put in order and change status", async () => {
    const current = page.locator("[data-task]:focus");
    await press("k", "k", "k", "k");
    await expect(current).toContainText("Dig");
    await press("j");
    await expect(current).toContainText("Sow");
    await press("Control+ArrowUp");
    await board(page).toEqual([["Sow", "Dig", "Water", "Weed"], [], [], []]);
    await expect(current).toContainText("Sow");
    await press("Control+ArrowRight");
    await board(page).toEqual([["Dig", "Water", "Weed"], ["Sow"], [], []]);
    await expect(current).toContainText("Sow");
    await pick("p", "urg");
    await pick("d", "tomorrow");
    await expect(current).toContainText("Tomorrow");
    await pick("s", "done");
    await board(page).toEqual([["Dig", "Water", "Weed"], [], [], ["Sow"]]);
  });

  await test.step("take it back, and bring it again", async () => {
    await press("Control+z");
    await board(page).toEqual([["Dig", "Water", "Weed"], ["Sow"], [], []]);
    await press("Control+Shift+z");
    await board(page).toEqual([["Dig", "Water", "Weed"], [], [], ["Sow"]]);
  });

  await test.step("change several in the list at once", async () => {
    await press("3");
    const rows = page.getByRole("grid", { name: "Tasks" }).locator("[data-task]");
    await expect(rows).toHaveCount(4);
    const current = page.locator("[data-task]:focus");
    // The same task is current in every view.
    await expect(current).toContainText("Sow");
    await press("k", "k", "k", "k");
    await expect(current).toContainText("Dig");
    await press("Shift+ArrowDown");
    await pick("p", "high");
    for (const title of ["Dig", "Water"]) await expect(rows.filter({ hasText: title }).getByLabel("High")).toBeVisible();
    await press("Escape", "F2");
    await keyboard.type("Water twice");
    await press("Enter");
    await expect(rows.filter({ hasText: "Water twice" })).toBeVisible();
  });

  await test.step("open a task and write in it", async () => {
    await press("Enter");
    const panel = page.getByRole("complementary", { name: "Water twice" });
    await expect(panel).toBeVisible();
    await press("Control+Enter");
    await expect(page.getByRole("tab", { selected: true })).toHaveText("Water twice");
    // Tab reaches the subtasks like every other control.
    const add = page.getByRole("button", { name: "Add a subtask" });
    for (let i = 0; i < 40 && !(await add.evaluate((button) => button === document.activeElement)); i++) await press("Tab");
    await press("Enter");
    await keyboard.type("Morning");
    await press("Enter");
    await keyboard.type("Evening");
    await press("Enter", "Escape");
    await expect(page.getByRole("list", { name: "Subtasks" }).getByRole("listitem")).toHaveCount(2);
  });

  await test.step("filter, then clear the filter", async () => {
    await find("garden");
    await press("3", "f");
    await expect(page.getByRole("dialog")).toBeVisible();
    await keyboard.type("prio");
    await press("Enter");
    await keyboard.type("high");
    await press("Enter", "Escape");
    const rows = page.getByRole("grid", { name: "Tasks" }).locator("[data-task]");
    await expect(rows).toHaveCount(2);
  });

  await test.step("delete a task and get it back", async () => {
    const rows = page.getByRole("grid", { name: "Tasks" }).locator("[data-task]");
    await press("j", "Delete");
    await expect(rows).toHaveCount(1);
    await find("trash");
    await expect(page.getByRole("tab", { selected: true })).toHaveText("Trash");
    const restore = page.getByRole("button", { name: /^Restore/ });
    for (let i = 0; i < 40 && !(await restore.evaluate((button) => button === document.activeElement)); i++) await press("Tab");
    await press("Enter");
    await expect(restore).toHaveCount(0);
    await find("garden");
    await expect(rows).toHaveCount(2);
  });
});
