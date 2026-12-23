import { expect, test } from "@playwright/test";

test("backs up now and moves the folder", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name: "Settings" }).click();
  const rows = page.getByRole("button", { name: /^Restore (Today|Yesterday|\d)/ });
  await expect(rows).toHaveCount(4);
  await page.getByRole("button", { name: "Back up now" }).click();
  await expect(rows).toHaveCount(5);

  await page.getByRole("button", { name: "Change folder" }).click();
  await expect(page.getByText("E:\\Backups", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Use the default" }).click();
  await expect(page.getByRole("button", { name: "Use the default" })).toBeHidden();
});

test("asks before a restore, and says why one failed", async ({ page }) => {
  await page.goto("/?scenario=refuse-save");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Restore Yesterday" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Restore this backup?" });
  await expect(dialog).toContainText("saved as a backup first");
  await dialog.getByRole("button", { name: "Replace my data" }).click();
  await expect(dialog.getByRole("alert")).toContainText("The disk is full");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a workspace that does not open can be brought back from a backup", async ({ page }) => {
  await page.goto("/?scenario=broken");
  await page.getByRole("button", { name: /^Restore Today/ }).click();
  await page.getByRole("button", { name: "Replace my data" }).click();
  await expect(page.getByRole("navigation")).toBeVisible();
});
