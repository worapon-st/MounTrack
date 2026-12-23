import { expect, test, type Page } from "@playwright/test";

const demo = (page: Page) => page.goto("/?scenario=demo");
const text = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true });
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

async function find(page: Page, words: string) {
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type(words);
  await page.keyboard.press("Enter");
}

/** A new doc, with the cursor in its text. */
async function newDoc(page: Page, title: string) {
  await page.getByRole("button", { name: "Docs", exact: true }).click();
  await page.getByRole("button", { name: "Create doc", exact: true }).first().click();
  await expect(page.getByRole("textbox", { name: "Title" })).toBeFocused();
  await page.keyboard.type(title);
  await page.keyboard.press("Enter");
  await text(page).click();
}

test("a doc is written with keys and saves itself", async ({ page }) => {
  await demo(page);
  await newDoc(page, "Meeting");
  await expect(page.getByRole("navigation", { name: "Docs" }).getByRole("button", { name: "Meeting" })).toBeVisible();
  await page.keyboard.type("## Plan");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- first");
  await page.keyboard.press("Enter");
  await page.keyboard.type("สอง");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/to-do");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Buy rope");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Sort tools");
  await expect(text(page).getByRole("heading", { name: "Plan" })).toBeVisible();
  await expect(text(page).getByRole("listitem")).toHaveText(["first", "สอง", "Buy rope", "Sort tools"]);
  await text(page).getByRole("checkbox", { name: "Buy rope" }).click();
  await saved(page);

  await find(page, "Data model");
  await find(page, "Meeting");
  await expect(text(page).getByRole("listitem")).toHaveText(["first", "สอง", "Buy rope", "Sort tools"]);
  await expect(text(page).getByRole("checkbox", { name: "Buy rope" })).toBeChecked();
  await expect(text(page).getByRole("checkbox", { name: "Sort tools" })).not.toBeChecked();
});

test("typing [[ links to a task, and the task shows the link back under its new name", async ({ page }) => {
  await demo(page);
  await newDoc(page, "Plan");
  await page.keyboard.type("First [[sqlite");
  await page.keyboard.press("Enter");
  await page.keyboard.type("then rest");
  await saved(page);
  await text(page).getByRole("button", { name: "Write SQLite migrations" }).click();

  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: /^Plan First Write SQLite migrations then rest/ })).toBeVisible();
  const title = main.getByRole("textbox", { name: "Title" });
  await title.fill("Write the database");
  await title.press("Enter");
  await main.getByRole("button", { name: /^Plan First Write the database/ }).click();
  await expect(text(page).getByRole("button", { name: "Write the database" })).toBeVisible();
});

test("[[ can create the doc it links to, and a link to a deleted doc offers to", async ({ page }) => {
  await demo(page);
  await newDoc(page, "Plan");
  await page.keyboard.type("See [[Rope knots");
  await page.getByRole("option", { name: "Create doc “Rope knots”" }).click();
  const link = text(page).getByRole("button", { name: "Rope knots" });
  await expect(link).toBeVisible();
  await saved(page);

  const tree = page.getByRole("navigation", { name: "Docs" });
  await tree.getByRole("button", { name: "Rope knots" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(tree.getByRole("button", { name: "Rope knots" })).toBeHidden();
  await expect(link).toHaveAttribute("title", /not here any more/);
  await link.click();
  await expect(tree.getByRole("button", { name: "Rope knots" })).toBeVisible();
  await expect(link).not.toHaveAttribute("title", /./);
});

test("the menu for blocks works without a mouse and Escape closes it", async ({ page }) => {
  await demo(page);
  await newDoc(page, "Blocks");
  await page.keyboard.type("a and/or b");
  await expect(page.getByRole("listbox")).toBeHidden();
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(page.getByRole("option")).toHaveCount(14);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/table");
  await page.keyboard.press("Enter");
  await expect(text(page).getByRole("columnheader")).toHaveCount(3);
  await page.keyboard.type("Name");
  await page.getByRole("button", { name: "Add a column after" }).click();
  await expect(text(page).getByRole("columnheader")).toHaveCount(4);

  await page.getByRole("button", { name: "Add a block" }).click();
  await page.keyboard.type("tasks");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Chores");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Tasks of Chores" })).toContainText("Water the plants");
  await saved(page);
});

test("selected words get a style and a web address", async ({ page }) => {
  await demo(page);
  await newDoc(page, "Style");
  await page.keyboard.type("Read the guide");
  await page.keyboard.press("Control+Shift+ArrowLeft");
  await page.getByRole("toolbar", { name: "Text style" }).getByRole("button", { name: "Bold" }).click();
  await expect(text(page).locator("strong")).toHaveText("guide");
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await page.keyboard.type("javascript:alert(1)");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("not a web address");
  await page.getByRole("textbox", { name: "Web address" }).fill("example.com/guide");
  await page.keyboard.press("Enter");
  await expect(text(page).getByRole("link", { name: "guide" })).toHaveAttribute("href", "https://example.com/guide");
});

test("an older version comes back, and Undo takes that back", async ({ page }) => {
  // The sample data counts back from now, so shortly after midnight it falls on other days.
  await page.clock.install({ time: new Date().setHours(14, 0, 0, 0) });
  await demo(page);
  await find(page, "Data model");
  await expect(text(page)).toContainText("trigram index");
  await page.getByRole("button", { name: "Older versions" }).click();
  await page.getByRole("button", { name: /^Yesterday/ }).click();
  await page.getByRole("button", { name: "Go back to this version" }).click();
  await expect(text(page)).toHaveText("SQLite is the source of truth.");
  await page.keyboard.press("Control+KeyZ");
  await expect(text(page)).toContainText("trigram index");
});

test("docs go inside other docs, and a tag finds docs and tasks", async ({ page }) => {
  await demo(page);
  await find(page, "Journal");
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Move into" }).hover();
  await page.getByRole("menuitem", { name: "Electronics bench" }).click();
  await expect(page.getByRole("navigation", { name: "Around this doc" })).toContainText("Electronics bench");

  await page.getByRole("button", { name: "Add a tag" }).click();
  await page.keyboard.type("database");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "database", exact: true }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("#database");
  await expect(main.getByRole("listitem")).toHaveCount(3);
});

test("search finds a Thai phrase inside a long sentence", async ({ page }) => {
  await demo(page);
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type("ภาษาไทย");
  await expect(page.getByRole("option", { name: /Data model.*ค้นหาภาษาไทยได้ด้วย/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tab", { name: "Data model" })).toHaveAttribute("aria-selected", "true");
});

test("the graph is walked with the arrow keys", async ({ page }) => {
  await demo(page);
  await find(page, "Data model");
  await page.getByRole("button", { name: "Open graph" }).click();
  const card = page.getByRole("region", { name: "Data model" });
  await expect(card).toContainText("Linked to 6 items");
  await card.getByRole("button", { name: "Backup guide" }).click();
  await expect(page.getByRole("region", { name: "Backup guide" })).toBeVisible();
  await page.getByRole("application").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("region", { name: "Backup guide" })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Tasks", exact: true }).click();
  await expect(page.getByRole("application")).toHaveAccessibleName(/^11 items/);
});

test("text that cannot be saved stays, and says so", async ({ page }) => {
  await page.goto("/?scenario=refuse-write");
  await find(page, "Data model");
  await text(page).click();
  await page.keyboard.type("Mine. ");
  await expect(page.getByRole("alert")).toContainText("Your text is still here");
  await find(page, "Journal");
  await find(page, "Data model");
  await expect(text(page)).toContainText("Mine.");
});
