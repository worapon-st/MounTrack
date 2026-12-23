import { expect, test, type Page } from "@playwright/test";

async function openSetup(page: Page, place: string, item: string) {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name: place, exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: item }).click();
}

test("statuses are added, renamed, ordered and deleted with their tasks moved", async ({ page }) => {
  await openSetup(page, "Personal", "Statuses");
  const dialog = page.getByRole("dialog", { name: "Statuses of Personal" });
  await dialog.getByLabel("New status").fill("Waiting");
  await page.keyboard.press("Enter");
  const names = () => expect.poll(() => dialog.getByLabel(/^Name of/).evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value)));
  await names().toEqual(["To do", "In progress", "Review", "Done", "Waiting"]);

  await dialog.getByRole("button", { name: "More for Waiting" }).click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await names().toEqual(["To do", "In progress", "Review", "Waiting", "Done"]);

  await dialog.getByLabel("Name of Review").fill("Check");
  await page.keyboard.press("Enter");
  await dialog.getByLabel("Name of Waiting").fill("");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog.getByLabel("Name of Waiting")).toHaveValue("Waiting");

  await dialog.getByRole("button", { name: "More for In progress" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await dialog.getByLabel("Move its tasks to").selectOption("To do");
  await dialog.getByRole("button", { name: "Delete “In progress”" }).click();
  await names().toEqual(["To do", "Check", "Waiting", "Done"]);
});

test("a list gets its own statuses and can go back to the ones of its space", async ({ page }) => {
  await openSetup(page, "Reading list", "Statuses");
  const dialog = page.getByRole("dialog", { name: "Statuses of Reading list" });
  await expect(dialog.getByLabel("New status")).toBeHidden();
  await dialog.getByRole("radio", { name: "Its own" }).click();
  await dialog.getByLabel("Name of Review").fill("Halfway");
  await page.keyboard.press("Enter");
  await dialog.getByRole("radio", { name: "Same as Personal" }).click();
  await expect(dialog.getByRole("listitem").filter({ hasText: "Review" })).toBeVisible();
});

test("a new field with options can be filled in on a task", async ({ page }) => {
  await openSetup(page, "Reading list", "Custom fields");
  const dialog = page.getByRole("dialog", { name: "Custom fields of Reading list" });
  await expect(dialog).toContainText("Effort");
  await dialog.getByLabel("Type of field").selectOption("One option");
  await dialog.getByLabel("New field").fill("Shelf");
  await page.keyboard.press("Enter");
  await dialog.getByLabel("New option for Shelf").fill("Design");
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("Name of the option Design")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Reading list", exact: true }).click();
  await page.keyboard.press("j");
  await page.keyboard.press("Enter");
  const panel = page.getByRole("complementary", { name: "The Design of Everyday Things" });
  await panel.getByRole("button", { name: /Shelf/ }).click();
  await page.keyboard.type("des");
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("button", { name: /Shelf/ })).toContainText("Design");
});

test("a tag is renamed everywhere from Settings", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("Name of the tag database").fill("data");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Name of the tag data")).toBeVisible();
  await page.getByRole("button", { name: "Move the tag docs to Trash" }).click();
  await expect(page.getByLabel("Name of the tag docs")).toBeHidden();
  await page.getByRole("button", { name: "ProjTracker", exact: true }).click();
  await page.keyboard.press("3");
  await expect(page.getByRole("row", { name: /Write SQLite migrations/ })).toContainText("data");
});
