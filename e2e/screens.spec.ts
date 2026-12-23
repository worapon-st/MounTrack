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
  { name: "settings", scenario: "demo", open: openSettings },
  { name: "settings-stress", scenario: "stress", width: 1024, open: openSettings },
  { name: "restore", scenario: "demo", open: async (page) => (await openSettings(page), await page.getByRole("button", { name: "Restore Today" }).click()) },
  { name: "components", scenario: "demo", height: 1900, open: openComponents },
];

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Settings" }).click();
}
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

// Without motion a screen is in its end state at once, so pictures need no long wait.
test.use({ contextOptions: { reducedMotion: "reduce" } });

for (const { name, scenario, width = 1440, height = 900, open } of screens) {
  test(`${name} has no visual faults`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/?scenario=${scenario}`);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await open?.(page);
    await page.mouse.move(width - 20, height - 3);
    await page.evaluate(() => document.fonts.ready);
    for (const theme of ["dark", "light"]) {
      await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
      await page.waitForTimeout(150);
      await page.screenshot({ path: `shots/${name}-${theme}.png` });
      expect.soft(await audit(page), theme).toEqual([]);
    }
  });
}
