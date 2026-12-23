import { expect, test, type Page } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const timer = (page: Page) => page.getByRole("navigation", { name: "Main" }).getByRole("group", { name: "Timer" });

async function openTask(page: Page, title: string) {
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type(title);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tabpanel", { name: title })).toBeVisible();
}

test("one timer runs, shows in the sidebar, and counts for its task", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await expect(timer(page)).toContainText("Write SQLite migrations");
  await expect(timer(page)).toContainText(/42:\d\d/);

  await openTask(page, "Export docs to Markdown");
  await page.getByRole("button", { name: "Start the timer: Start timer" }).click();
  await expect(timer(page)).toContainText(/0:0\d/);
  await expect(timer(page)).toContainText("Export docs to Markdown");
  await expect(page.getByRole("button", { name: "Stop the timer: 1m" })).toBeVisible();

  await timer(page)
    .getByRole("button", { name: "Write SQLite migrations" })
    .or(timer(page).getByRole("button", { name: "Export docs to Markdown" }))
    .click();
  await page.keyboard.press("w");
  await expect(timer(page)).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Tracked 1m on “Export docs to Markdown”." })).toBeVisible();

  await page.keyboard.press("Control+KeyZ");
  await expect(timer(page)).toBeVisible();
  await openTask(page, "Write SQLite migrations");
  await expect(page.getByRole("button", { name: /Start the timer: 2h 1\dm of 4h/ })).toBeVisible();
});

test("finishing the task stops its timer", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await openTask(page, "Write SQLite migrations");
  await page.keyboard.press("s");
  await page.keyboard.type("done");
  await page.keyboard.press("Enter");
  await expect(timer(page)).toBeHidden();
});

test("time is added by hand, corrected and deleted", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await openTask(page, "Export docs to Markdown");
  await page.getByRole("button", { name: "Add time" }).click();
  await expect(page.getByRole("textbox", { name: "How long" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Write how long it took, such as 45m or 1h 30m.");
  await page.keyboard.type("1h30");
  await page.getByRole("textbox", { name: "Day" }).fill("yesterday");
  await page.getByRole("textbox", { name: "From" }).fill("9");
  await expect(page.getByText("Yesterday, 09:00 to 10:30")).toBeVisible();
  await page.keyboard.press("Enter");

  const entries = page.getByRole("list", { name: "Time entries" });
  await expect(entries.getByRole("listitem")).toHaveText(/Yesterday.*09:00 to 10:30.*1h 30m/);
  await expect(page.getByRole("button", { name: "Start the timer: 1h 30m" })).toBeVisible();

  await entries
    .getByRole("button", { name: /09:00 to 10:30/ })
    .first()
    .click();
  await page.getByRole("textbox", { name: "How long" }).fill("2h");
  await page.keyboard.press("Enter");
  await expect(entries.getByRole("listitem")).toHaveText(/09:00 to 11:00.*2h/);

  await entries
    .getByRole("button", { name: /09:00 to 11:00/ })
    .first()
    .click();
  await page.getByRole("textbox", { name: "Day" }).fill("2099-01-01");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("in the future");
  await page.keyboard.press("Escape");

  await entries.getByRole("listitem").hover();
  await page.getByRole("button", { name: /^More for Yesterday/ }).click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(entries.getByRole("listitem")).toHaveCount(0);
  await page.keyboard.press("Control+KeyZ");
  await expect(entries.getByRole("listitem")).toHaveCount(1);
});

test("Today shows seven days, and the week page adds them up", async ({ page }) => {
  // The sample data counts back from now, so shortly after midnight it falls on other days.
  await page.clock.install({ time: new Date().setHours(14, 0, 0, 0) });
  await page.goto("/?scenario=demo");
  const today = page.getByRole("region", { name: "Time tracked" });
  await expect(today.getByRole("button", { name: /in 7 days/ })).toHaveText(/^9h 5\dm in 7 days$/);
  await expect(today).toContainText("mostly Write SQLite migrations");
  await today.getByRole("button", { name: /, 2h 27m$/ }).hover();
  await expect(today).toContainText("2h 27m, mostly Drag and drop on the board");
  await expect(page.getByRole("grid", { name: "Do today" })).toContainText(/1h 4\dm left/);

  await today.getByRole("button", { name: /in 7 days/ }).click();
  const page2 = page.getByRole("main");
  await expect(page2.getByRole("rowheader", { name: "Write SQLite migrations" })).toBeVisible();
  await expect(page2.getByRole("button", { name: "Week after" })).toBeDisabled();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page2).toContainText("No time tracked in this week");
  await page2.getByRole("button", { name: "This week" }).click();
  await expect(page2.getByRole("rowheader", { name: "All tasks" })).toBeVisible();
});
