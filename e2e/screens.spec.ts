import { expect, test, type Page } from "@playwright/test";
import { audit } from "./audit";

/** Every screen in both themes. Pictures go to shots/, to hold next to reference/mockups. */
const screens: { name: string; scenario: string; width?: number; height?: number; open?: (page: Page) => Promise<void> }[] = [
  { name: "today-first-run", scenario: "empty" },
  { name: "today", scenario: "demo" },
  { name: "today-1024", scenario: "demo", width: 1024 },
  { name: "today-880", scenario: "demo", width: 880 },
  { name: "projects", scenario: "demo", open: (page) => page.getByRole("button", { name: "Projects", exact: true }).click() },
  { name: "projects-empty", scenario: "empty", open: (page) => page.getByRole("button", { name: "Projects", exact: true }).click() },
  { name: "projects-stress", scenario: "stress", open: (page) => page.getByRole("button", { name: "Projects", exact: true }).first().click() },
  { name: "space-long-name", scenario: "stress", width: 1024, open: openLongSpace },
  { name: "new-space", scenario: "demo", open: (page) => page.getByRole("button", { name: "Create space" }).click() },
  { name: "palette", scenario: "demo", open: (page) => page.keyboard.press("Control+KeyK") },
  { name: "shortcuts", scenario: "demo", open: (page) => page.keyboard.press("Shift+Slash") },
  { name: "failed-to-load", scenario: "broken" },
  { name: "components", scenario: "demo", height: 1900, open: openComponents },
];

async function choose(page: Page, text: string) {
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
}
async function openLongSpace(page: Page) {
  await choose(page, "Everything about moving");
}
async function openComponents(page: Page) {
  await choose(page, "Components");
}

for (const { name, scenario, width = 1440, height = 900, open } of screens) {
  for (const theme of ["dark", "light"] as const) {
    test(`${name} in ${theme} has no visual faults`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/?scenario=${scenario}`);
      await expect(page.getByRole("heading").first()).toBeVisible();
      if (theme === "light") {
        // A window that failed to load has no switch, so it stays dark.
        test.skip(scenario === "broken");
        await page.getByRole("button", { name: "Use the light theme" }).click();
      }
      await open?.(page);
      await page.mouse.move(width - 20, height - 3);
      await page.waitForTimeout(600);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `shots/${name}-${theme}.png` });
      expect(await audit(page)).toEqual([]);
    });
  }
}
