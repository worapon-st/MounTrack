import { expect, test, type Page } from "@playwright/test";

const notes = (page: Page) => page.locator("[data-note]");
const field = (page: Page) => page.getByRole("textbox", { name: "Write a note to yourself" });

async function openChat(page: Page, scenario = "demo") {
  await page.goto(`/?scenario=${scenario}`);
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(field(page)).toBeFocused();
}

test("a note is written, changed, deleted and brought back with the keys alone", async ({ page }) => {
  await openChat(page, "empty");
  await expect(page.getByText("No notes yet")).toBeVisible();
  await page.keyboard.type("ความคิดแรก #งาน");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("- second line");
  await page.keyboard.press("Enter");
  await expect(notes(page)).toHaveCount(1);
  await expect(notes(page).getByRole("listitem")).toHaveText("•second line");
  await expect(field(page)).toHaveValue("");

  await page.keyboard.type("Another one");
  await page.keyboard.press("Enter");
  await expect(notes(page)).toHaveCount(2);
  await page.keyboard.press("ArrowUp");
  await expect(notes(page).last()).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.type(" thing");
  await page.keyboard.press("Enter");
  await expect(notes(page).last()).toContainText("Another one thing");
  await expect(notes(page).last()).toBeFocused();

  await page.keyboard.press("Delete");
  await expect(notes(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(notes(page)).toHaveCount(2);
  await expect(notes(page).last()).toContainText("Another one thing");
});

test("a note turns into a task, and each shows the other", async ({ page }) => {
  await openChat(page);
  await page.keyboard.type("**Fix** the gate #garden");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("The hinge is loose.");
  await page.keyboard.press("Enter");
  await notes(page).last().hover();
  await notes(page).last().getByRole("button", { name: "Turn into a task" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("textbox", { name: "Title" })).toHaveValue("Fix the gate");
  await expect(dialog).toContainText("The hinge is loose.");
  await expect(dialog).toContainText("garden");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();

  const link = notes(page).last().getByRole("button", { name: "Fix the gate" });
  await expect(link).toBeVisible();
  await expect(notes(page).last().getByRole("button", { name: "Turn into a task" })).toHaveCount(0);
  await link.click();
  await expect(page.getByRole("heading", { name: "Fix the gate" })).toBeAttached();
  await page.getByRole("main").getByRole("button", { name: /^Note/ }).click();
  await expect(notes(page).last()).toBeFocused();
});

test("a note is added to a doc", async ({ page }) => {
  await openChat(page);
  await page.keyboard.type("Keep this sentence");
  await page.keyboard.press("Enter");
  await expect(notes(page).last()).toContainText("Keep this sentence");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("d");
  await page.keyboard.type("Loose thoughts");
  await page.getByRole("option", { name: /Loose thoughts/ }).click();
  await notes(page).last().getByRole("button", { name: "Loose thoughts" }).click();
  await expect(page.getByRole("main")).toContainText("Keep this sentence");
});

test("Find and the page of a tag lead to a note", async ({ page }) => {
  await openChat(page);
  await notes(page).filter({ hasText: "weekly review" }).getByRole("button", { name: "#ux" }).click();
  await page.getByRole("region", { name: /Notes/ }).getByRole("button", { name: /weekly review/ }).click();
  await expect(notes(page).filter({ hasText: "weekly review" })).toBeFocused();

  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type("real one");
  await page.getByRole("option", { name: /migration test/ }).click();
  await expect(notes(page).filter({ hasText: "migration test" })).toBeFocused();
});

test("many notes start at the newest, and older ones come when asked", async ({ page }) => {
  await openChat(page, "notes");
  await expect(notes(page)).toHaveCount(100);
  await expect(notes(page).last()).toBeInViewport();
  await page.getByRole("button", { name: "Show earlier notes" }).click();
  await expect(notes(page)).toHaveCount(200);

  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type("very first");
  await page.getByRole("option", { name: "The very first one" }).click();
  const oldest = notes(page).filter({ hasText: "The very first one" });
  await expect(oldest).toBeFocused();
  await expect(oldest).toBeInViewport();
});

test("a refused note comes back to the field", async ({ page }) => {
  await openChat(page, "refuse-write");
  await page.keyboard.type("Do not lose me");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(field(page)).toHaveValue("Do not lose me");
});
