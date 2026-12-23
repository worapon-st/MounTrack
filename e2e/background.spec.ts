import { expect, test } from "@playwright/test";

test("a run stops at once, and one that waits comes after it", async ({ page }) => {
  const panel = page.locator("[data-agent-panel]");
  const send = async (text: string) => {
    await page.getByRole("textbox", { name: "Tell the agent what to do" }).fill(text);
    await page.keyboard.press("Enter");
  };
  await page.goto("/?scenario=demo");
  await page.getByRole("navigation").getByRole("button", { name: "ProjTracker", exact: true }).click();
  await send("Do this slowly");
  const runs = panel.locator("[data-run]");
  await expect(runs.first().getByText(/Working for/)).toBeVisible();
  await send("What is open?");
  await expect(runs.last().getByText("Waiting for its turn")).toBeVisible();

  await runs.first().getByRole("button", { name: "Pause" }).click();
  await expect(runs.first().getByText(/Paused after/)).toBeVisible();
  await runs.first().getByRole("button", { name: "Continue" }).click();
  await runs.first().getByRole("button", { name: "Stop" }).click();
  await expect(runs.first().getByText(/Stopped after/)).toBeVisible();
  await expect(runs.last().getByText(/open tasks here/)).toBeVisible();
  const steps = await runs.first().getByRole("listitem").count();
  await page.waitForTimeout(700);
  await expect(runs.first().getByRole("listitem")).toHaveCount(steps);
  await expect(page.getByRole("region", { name: "Suggestions" })).toBeHidden();
});

test("after a restart a run is shown as stopped, and Continue goes on", async ({ page }) => {
  await page.goto("/?scenario=agent-left");
  const stopped = page.getByRole("region", { name: "The agent stopped" });
  await expect(stopped).toContainText("The app was closed before this was finished.");
  await stopped.getByRole("button", { name: "Continue" }).click();
  await expect(stopped).toBeHidden();
});

test("I follow and steer what it does from Today", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("radio", { name: "Ask", exact: true }).click();
  await page.getByRole("textbox", { name: "Write a note or a task" }).fill("Do this slowly");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Tell the agent what to do" })).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("region", { name: "The agent is working" }).getByRole("button", { name: "Pause" }).click();
  const paused = page.getByRole("region", { name: "The agent is paused" });
  await expect(paused).toContainText("Do this slowly");
  await paused.getByRole("button", { name: "Stop" }).click();
  await expect(paused).toBeHidden();
});

test("a run ends at the step limit from Settings, and says so", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("textbox", { name: "Step limit" }).fill("2");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Control+KeyJ");
  await page.getByRole("textbox", { name: "Tell the agent what to do" }).fill("Do this slowly");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-agent-panel]").getByText("It reached the limit of 2 steps.")).toBeVisible();
});
