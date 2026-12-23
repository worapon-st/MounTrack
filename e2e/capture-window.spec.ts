import { expect, test } from "@playwright/test";

test("the small window keeps a task without the mouse", async ({ page }) => {
  await page.goto("/?scenario=demo&window=capture");
  const field = page.getByRole("textbox", { name: "Write a note or a task" });
  await expect(field).toBeFocused();
  await page.keyboard.type("จ่ายค่าไฟพรุ่งนี้");
  await expect(page.getByRole("form", { name: "Capture" })).toContainText("Tomorrow");
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
});

test("without a list the small window says what to do", async ({ page }) => {
  await page.goto("/?scenario=empty&window=capture");
  await page.getByRole("textbox").fill("Buy bread");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("A task needs a list.");
  await expect(page.getByRole("textbox")).toHaveValue("Buy bread");
});

test("a key that another program has is explained, and another one can be chosen", async ({ page }) => {
  await page.goto("/?scenario=key-taken");
  await expect(page.getByRole("alert")).toContainText("Another program already uses Ctrl + Alt + N.");
  await page.getByRole("button", { name: "Open Settings" }).click();
  const setting = page.getByRole("region", { name: "Quick capture" });
  await expect(setting.getByRole("alert")).toContainText("Another program already uses");

  await setting.getByRole("button", { name: "Change keys" }).click();
  await page.keyboard.press("Control+Alt+Space");
  await expect(setting.getByRole("alert")).toContainText("Ctrl + Alt + Space");
  await page.keyboard.press("Control+Shift+Space");
  await expect(setting.getByRole("alert")).toHaveCount(0);
  await expect(setting).toContainText("CtrlShiftSpace");

  await setting.getByRole("button", { name: "Turn off" }).click();
  await expect(setting).toContainText("Turned off");
  await setting.getByRole("button", { name: "Choose keys" }).click();
  await page.keyboard.press("Escape");
  await expect(setting).toContainText("Turned off");
});
