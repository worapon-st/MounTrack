import { expect, test, type Page } from "@playwright/test";

async function openOverview(page: Page, name: string) {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name, exact: true }).click();
  await page.keyboard.press("1");
}
const group = (page: Page, name: string) => page.getByRole("group", { name, exact: true });

test("a project shows its facts, what is next and what happened", async ({ page }) => {
  await openOverview(page, "ProjTracker");
  await expect(page.getByLabel("Summary")).toHaveValue("A local-first workspace for tasks, docs and notes, for one person.");
  await expect(group(page, "Properties")).toContainText("High");
  await expect(group(page, "Next up")).toContainText("Choose the doc editor");
  await group(page, "Next up").getByRole("button").click();
  await page.keyboard.press("s");
  await page.keyboard.type("done");
  await page.keyboard.press("Enter");
  await page.getByRole("tab", { name: "ProjTracker" }).click();
  await expect(page.getByRole("region", { name: "Latest changes" })).toContainText("You finished Choose the doc editor");
  await expect(group(page, "Next up")).toContainText("Drag and drop on the board");
});

test("a plain list becomes a project", async ({ page }) => {
  await openOverview(page, "Reading list");
  await page.getByLabel("Summary").fill("Books to finish this winter");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add status" }).click();
  await page.keyboard.type("active");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add dates" }).click();
  await page.getByRole("radio", { name: "Due" }).click();
  await page.getByRole("dialog", { name: "Dates" }).getByRole("button", { name: "Tomorrow" }).click();
  await page.keyboard.press("Escape");
  await expect(group(page, "Properties")).toContainText("Due Tomorrow");
  await page.getByRole("button", { name: "Add tags" }).click();
  await page.keyboard.type("winter");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(group(page, "Properties")).toContainText("winter");

  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await expect(page.getByRole("region", { name: "Personal" })).toContainText("Books to finish this winter");
});

test("a link is added without https and can be removed", async ({ page }) => {
  await openOverview(page, "Reading list");
  await page.getByRole("button", { name: "Add a doc or a link" }).click();
  await page.getByRole("menuitem", { name: "Web link" }).click();
  await page.keyboard.type("example.com/books");
  await page.keyboard.press("Enter");
  const link = group(page, "Resources").getByRole("button", { name: "Open: example.com/books" });
  await expect(link).toHaveAttribute("title", "https://example.com/books");
  await page.getByRole("button", { name: "More for example.com/books" }).click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(link).toBeHidden();
});

test("a doc belongs to a project under the name it has now", async ({ page }) => {
  await openOverview(page, "Reading list");
  const resources = group(page, "Resources");
  await resources.getByRole("button", { name: "Add a doc or a link" }).click();
  await page.getByRole("menuitem", { name: "Doc", exact: true }).click();
  await page.keyboard.type("journal");
  await page.keyboard.press("Enter");
  await resources.getByRole("button", { name: "Open doc: Journal" }).click();
  const title = page.getByRole("main").getByRole("textbox", { name: "Title" });
  await expect(title).toHaveValue("Journal");
  await title.fill("Reading diary");
  await title.press("Enter");
  await page.getByRole("tab", { name: "Reading list" }).click();
  await expect(resources.getByRole("button", { name: "Open doc: Reading diary" })).toBeVisible();

  await resources.getByRole("button", { name: "Add a resource" }).click();
  await page.getByRole("menuitem", { name: "Doc", exact: true }).click();
  await page.keyboard.type("Books to lend");
  await page.keyboard.press("Enter");
  await expect(resources.getByRole("button", { name: "Open doc: Books to lend" })).toBeVisible();
});

test("a space shows its folders and lists, and the empty one asks for a list", async ({ page }) => {
  await openOverview(page, "Personal");
  const lists = page.getByRole("region", { name: "Lists" });
  await expect(lists.getByRole("button", { name: /ProjTracker.*2 of 8 done/ })).toBeVisible();
  await lists.getByRole("button", { name: /Reading list/ }).click();
  await expect(page.getByRole("tab", { name: "Reading list" })).toHaveAttribute("aria-selected", "true");

  await page.goto("/?scenario=space");
  await page.getByRole("button", { name: "Personal", exact: true }).click();
  await page.getByRole("main").getByRole("button", { name: "Create list" }).click();
  await expect(page.getByRole("dialog", { name: "New list" })).toBeVisible();
});
