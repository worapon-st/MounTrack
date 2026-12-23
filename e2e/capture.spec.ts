import { expect, test, type Page } from "@playwright/test";

const box = (page: Page) => page.getByRole("form", { name: "Capture" });
const field = (page: Page) => page.getByRole("textbox", { name: "Write a note or a task" });
const kind = (page: Page, name: string) => box(page).getByRole("radio", { name });

async function start(page: Page, scenario = "demo") {
  await page.goto(`/?scenario=${scenario}`);
  await expect(field(page)).toBeVisible();
  await page.keyboard.press("n");
  await expect(field(page)).toBeFocused();
}

test("a task is read, shown and made with its day, time, priority and tag", async ({ page }) => {
  await start(page);
  await page.keyboard.type("โทรหาช่างแอร์วันนี้ 18:00 ด่วน #home");
  await expect(kind(page, "Task")).toBeChecked();
  await expect(box(page)).toContainText("Today 18:00");
  await expect(box(page)).toContainText("Urgent");
  await expect(box(page)).toContainText("home");
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
  const row = page.getByRole("grid", { name: "Do today" }).getByRole("row", { name: /โทรหาช่างแอร์/ });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText("วันนี้");
  await expect(row).toContainText("18:00");
});

test("a thought is kept as a note in Chat", async ({ page }) => {
  await start(page);
  await page.keyboard.type("Idea: colour the graph by project #ux");
  await expect(kind(page, "Note")).toBeChecked();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator("[data-note]").last()).toContainText("Idea: colour the graph by project");
  await expect(page.locator("[data-note]").last()).toBeFocused();
});

test("everything it reads can be changed before it is kept", async ({ page }) => {
  await start(page);
  await page.keyboard.type("Idea session with Sam tomorrow");
  await kind(page, "Task").click();
  await box(page).getByRole("button", { name: /Due date/ }).click();
  await page.getByRole("button", { name: "No date" }).click();
  await box(page).getByRole("button", { name: /List/ }).click();
  await page.keyboard.type("Chores");
  await page.keyboard.press("Enter");
  await expect(box(page).getByRole("button", { name: /Due date/ })).toHaveText("Due date: Due date");
  await box(page).getByRole("button", { name: "Add task" }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  // The word is part of the title again, as it was not a date.
  await expect(page.getByRole("heading", { name: "Idea session with Sam tomorrow" })).toBeAttached();
  await expect(page.getByRole("main")).toContainText("Chores");
});

test("half a text waits while I look elsewhere, and a refused one comes back", async ({ page }) => {
  await start(page, "refuse-write");
  await page.keyboard.type("Buy bread");
  await page.getByRole("button", { name: "Docs", exact: true }).first().click();
  await page.getByRole("tab", { name: "Today" }).click();
  await expect(field(page)).toHaveValue("Buy bread");
  await field(page).press("Enter");
  await expect(box(page).getByRole("alert")).toBeVisible();
  await expect(field(page)).toHaveValue("Buy bread");
});

test("without a list a note works and a task says what is missing", async ({ page }) => {
  await start(page, "empty");
  await page.keyboard.type("Buy bread");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Make a list first" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(field(page)).toHaveValue("Buy bread");
  await kind(page, "Note").click();
  await box(page).getByRole("button", { name: "Keep note" }).click();
  await expect(page.getByText("Kept the note in Chat.")).toBeVisible();
});

test("a note that becomes a task has the day it says", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await page.keyboard.type("Pick up the parcel today at 5pm");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-note]").last()).toContainText("Pick up");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("t");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("textbox", { name: "Title" })).toHaveValue("Pick up the parcel");
  await expect(dialog).toContainText("Today 17:00");
});
