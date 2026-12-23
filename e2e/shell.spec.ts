import { expect, test } from "@playwright/test";

const start = (scenario = "empty") => `/?scenario=${scenario}`;

test("creates a space with the mouse and opens it", async ({ page }) => {
  await page.goto(start());
  await page.getByRole("button", { name: "Create your first space" }).last().click();
  await page.getByLabel("Name").fill("Personal");
  await page.getByRole("dialog").getByRole("button", { name: "Create space" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("navigation").getByRole("button", { name: "Personal" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("tab", { name: "Personal" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Personal", level: 1 })).toBeVisible();
});

test("creates a space with the keyboard alone, straight from the search text", async ({ page }) => {
  await page.goto(start());
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type("งานบ้าน");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Name")).toHaveValue("งานบ้าน");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tab", { name: "งานบ้าน" })).toBeVisible();
});

test("says what is wrong and keeps what was typed", async ({ page }) => {
  await page.goto(start("refuse-create"));
  await page.getByRole("button", { name: "Create space" }).click();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Give the space a name.");
  await page.keyboard.type("Personal");
  await expect(page.getByRole("alert")).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("The disk is full");
  await expect(page.getByLabel("Name")).toHaveValue("Personal");
});

test("works with the network off", async ({ page, context }) => {
  await page.goto(start("demo"));
  await expect(page.getByRole("button", { name: "Personal", exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Create space" }).click();
  await page.keyboard.type("Offline");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tab", { name: "Offline" })).toBeVisible();
});

test("moves between tabs and closes them", async ({ page }) => {
  await page.goto(start("demo"));
  const active = page.getByRole("tab", { selected: true });
  for (const name of ["Docs", "Graph"]) await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("tab")).toHaveText(["Today", "Docs", "Graph"]);

  await page.keyboard.press("Control+Tab");
  await expect(active).toHaveText("Today");
  await page.keyboard.press("Control+Shift+Tab");
  await expect(active).toHaveText("Graph");
  await page.getByRole("tab", { name: "Docs" }).click({ button: "middle" });
  await expect(page.getByRole("tab")).toHaveText(["Today", "Graph"]);
  await page.keyboard.press("Control+KeyW");
  await page.keyboard.press("Control+KeyW");
  await expect(page.getByRole("tab")).toHaveText(["Today"]);
});

test("arrow keys move along the tabs and keep focus", async ({ page }) => {
  await page.goto(start("demo"));
  await page.getByRole("button", { name: "Docs", exact: true }).click();
  await page.getByRole("tab", { name: "Docs" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Today" })).toBeFocused();
});

test("single keys stay quiet while typing and while composing Thai", async ({ page }) => {
  await page.goto(start("demo"));
  await expect(page.getByRole("heading").first()).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });

  await page.getByRole("button", { name: "Create space" }).click();
  await page.keyboard.press("Shift+Slash");
  await expect(page.getByLabel("Name")).toHaveValue("?");
  await expect(dialog).toBeHidden();
  await page.keyboard.press("Escape");

  await page.evaluate(() =>
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Slash", shiftKey: true, isComposing: true })),
  );
  await expect(dialog).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { code: "Slash", key: "ฦ", shiftKey: true })));
  await expect(dialog).toBeVisible();
});

test("an open dialog keeps a half-typed name when Find is pressed", async ({ page }) => {
  await page.goto(start("demo"));
  await page.getByRole("button", { name: "Create space" }).click();
  await page.keyboard.type("Work");
  await page.keyboard.press("Control+KeyK");
  await expect(page.getByLabel("Name")).toHaveValue("Work");
});

test("Find closes with the keys that opened it", async ({ page }) => {
  await page.goto(start("demo"));
  await expect(page.getByRole("heading").first()).toBeVisible();
  await page.keyboard.press("Control+KeyK");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Control+KeyK");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("says so when tabs and settings cannot be saved, also with the sidebar collapsed", async ({ page }) => {
  await page.goto(start("refuse-save"));
  await page.getByRole("button", { name: "Collapse" }).click();
  await expect(page.getByRole("alert")).toContainText("not being saved");
});

test("a dialog returns focus to where it was opened", async ({ page }) => {
  await page.goto(start("demo"));
  const create = page.getByRole("button", { name: "Create space" });
  await create.click();
  await page.keyboard.press("Escape");
  await expect(create).toBeFocused();
});

test("focus survives going from Find to another dialog and back out", async ({ page }) => {
  await page.goto(start("demo"));
  const docs = page.getByRole("button", { name: "Docs", exact: true });
  await docs.focus();
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type("Attic");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(docs).toBeFocused();
});

test("shows every action before a long list of spaces", async ({ page }) => {
  await page.goto(start("stress"));
  await page.getByRole("button", { name: "Find" }).click();
  await expect(page.getByRole("option").first()).toContainText("Write a note or a task");
  await page.keyboard.type("สำรอง");
  await expect(page.getByRole("option").first()).toContainText("เขียนคู่มือการสำรองข้อมูล");
});

test("explains a failed start and offers to try again", async ({ page }) => {
  await page.goto(start("broken"));
  await expect(page.getByRole("alert")).toContainText("Your data did not open");
  await expect(page.getByRole("button", { name: "Close Workbench" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("says it is loading only when it takes a while", async ({ page }) => {
  await page.goto(start("slow"));
  await expect(page.getByText("Opening your workspace")).toBeVisible();
  await expect(page.getByRole("navigation")).toBeVisible();
});

test("a narrow window collapses the sidebar and a wide one brings it back", async ({ page }) => {
  await page.goto(start("demo"));
  const sidebar = page.getByRole("navigation");
  const width = async () => Math.round((await sidebar.boundingBox())?.width ?? 0);
  await expect.poll(width).toBe(236);
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect.poll(width).toBe(76);
  await expect(sidebar.getByText("Projects")).toBeVisible();
  await page.getByRole("button", { name: "Expand" }).click();
  await expect.poll(width).toBe(236);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect.poll(width).toBe(76);
});

test("goes straight to the end state with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(start("demo"));
  await page.getByRole("button", { name: "Collapse" }).click();
  const width = await page.getByRole("navigation").evaluate(
    (el) => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(el.getBoundingClientRect().width)))),
  );
  expect(width).toBe(76);
});
