import { expect, test } from "@playwright/test";

test("a deleted list waits in the Trash and comes back with its tasks", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name: "Trash", exact: true }).click();
  await expect(page.getByRole("heading", { name: "The Trash is empty" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Empty Trash" })).toBeHidden();

  const list = page.getByRole("button", { name: "Reading list", exact: true });
  await list.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(list).toBeHidden();
  const entry = page.getByRole("list", { name: "Deleted" }).getByRole("listitem");
  await expect(entry).toContainText("Reading list");
  await expect(entry).toContainText("list from Personal");

  await page.getByRole("button", { name: "Restore Reading list" }).click();
  await expect(page.getByRole("heading", { name: "The Trash is empty" })).toBeVisible();
  await list.click();
  await expect(page.getByText("The Design of Everyday Things").first()).toBeVisible();
});

test("emptying asks first, and Undo has nothing left to bring back", async ({ page }) => {
  await page.goto("/?scenario=demo");
  for (const name of ["Reading list", "Chores"]) {
    await page.getByRole("button", { name, exact: true }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  }
  await page.getByRole("button", { name: "Trash", exact: true }).click();
  await page.getByRole("button", { name: "Empty Trash" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("list", { name: "Deleted" }).getByRole("listitem")).toHaveCount(2);

  await page.getByRole("button", { name: "Restore Chores" }).press("Enter");
  await expect(page.getByRole("button", { name: "Restore Reading list" })).toBeFocused();
  await page.getByRole("button", { name: "Empty Trash" }).click();
  await page.getByRole("button", { name: "Delete 1 item for good" }).click();
  await expect(page.getByRole("heading", { name: "The Trash is empty" })).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(page.getByText("Nothing to undo.")).toBeVisible();
});
