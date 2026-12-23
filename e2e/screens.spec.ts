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
  { name: "space", scenario: "demo", open: (page) => openPlace(page, "Personal") },
  { name: "overview", scenario: "demo", open: (page) => openPlace(page, "ProjTracker", "1") },
  { name: "overview-1024", scenario: "demo", width: 1024, open: async (page) => (await choose(page, "ProjTracker"), await press(page, "1")) },
  { name: "overview-long", scenario: "stress", width: 1024, open: async (page) => (await openLongList(page), await page.keyboard.press("1"), await page.getByRole("button", { name: /10 of 40 done/ }).last().click(), await page.keyboard.press("1")) },
  { name: "overview-without-progress", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "1"), await page.getByRole("button", { name: "Hide progress" }).click()) },
  { name: "overview-folder", scenario: "demo", open: async (page) => (await openPlace(page, "Side projects", "1"), await page.getByRole("slider").focus(), await page.keyboard.press("Home"), await page.keyboard.press("ArrowRight")) },
  { name: "overview-new", scenario: "demo", open: (page) => openPlace(page, "Chores", "1") },
  { name: "overview-stress", scenario: "stress", width: 1024, open: async (page) => (await openLongList(page), await page.keyboard.press("1")) },
  { name: "board", scenario: "demo", open: (page) => openPlace(page, "ProjTracker", "2") },
  { name: "board-stress", scenario: "stress", width: 1024, open: async (page) => (await openLongList(page), await page.keyboard.press("2")) },
  { name: "board-panel-1024", scenario: "demo", width: 1024, open: async (page) => (await choose(page, "ProjTracker"), await press(page, "2"), await openPanel(page)) },
  { name: "list", scenario: "demo", open: (page) => openPlace(page, "ProjTracker", "3") },
  { name: "list-stress", scenario: "stress", width: 1024, open: async (page) => (await openLongList(page), await page.keyboard.press("3")) },
  { name: "list-selected", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "3"), await press(page, "j", "x", "j", "x")) },
  { name: "list-panel", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "3"), await openPanel(page)) },
  { name: "calendar", scenario: "demo", open: (page) => openPlace(page, "ProjTracker", "4") },
  { name: "calendar-week", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "4"), await page.getByRole("radio", { name: "Week" }).click()) },
  { name: "calendar-panel-1024", scenario: "demo", width: 1024, open: async (page) => (await choose(page, "ProjTracker"), await press(page, "4"), await page.getByRole("button", { name: /^No date/ }).click(), await openPanel(page)) },
  { name: "calendar-stress", scenario: "stress", width: 1024, open: async (page) => (await openLongList(page), await page.keyboard.press("4")) },
  { name: "calendar-week-stress", scenario: "stress", width: 1024, open: async (page) => (await openLongList(page), await page.keyboard.press("4"), await page.getByRole("radio", { name: "Week" }).click()) },
  { name: "calendar-empty", scenario: "space", open: async (page) => (await makeList(page), await page.keyboard.press("4")) },
  { name: "timeline", scenario: "demo", open: (page) => openPlace(page, "ProjTracker", "5") },
  { name: "timeline-week", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "5"), await page.getByRole("radio", { name: "Week" }).click()) },
  { name: "timeline-month", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "5"), await page.getByRole("radio", { name: "Month" }).click()) },
  { name: "timeline-panel-1024", scenario: "demo", width: 1024, open: async (page) => (await choose(page, "ProjTracker"), await press(page, "5"), await openPanel(page)) },
  { name: "timeline-stress", scenario: "stress", width: 1024, open: async (page) => (await openLongList(page), await page.keyboard.press("5")) },
  { name: "timeline-empty", scenario: "space", open: async (page) => (await makeList(page), await page.keyboard.press("5")) },
  { name: "blocked-by", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "5"), await page.locator("[data-task]").filter({ hasText: "Export docs" }).focus(), await press(page, "b")) },
  { name: "task-blocked", scenario: "demo", open: (page) => choose(page, "Design the command palette") },
  { name: "list-empty", scenario: "space", open: makeList },
  { name: "task", scenario: "demo", open: (page) => choose(page, "Write SQLite") },
  { name: "task-activity", scenario: "demo", open: async (page) => (await choose(page, "Write SQLite"), await page.getByRole("textbox", { name: "Write a comment" }).scrollIntoViewIfNeeded()) },
  { name: "task-activity-stress", scenario: "stress", width: 1024, height: 1700, open: async (page) => (await choose(page, "Task 3"), await page.getByRole("textbox", { name: "Write a comment" }).scrollIntoViewIfNeeded()) },
  { name: "task-stress", scenario: "stress", width: 1024, open: async (page) => (await openLongList(page), await press(page, "3", "j", "Control+Enter")) },
  { name: "doc", scenario: "demo", open: (page) => choose(page, "Data model") },
  { name: "doc-1024", scenario: "demo", width: 1024, open: (page) => choose(page, "Design notes") },
  { name: "doc-writing", scenario: "writing", height: 1700, open: (page) => choose(page, "Everything about moving") },
  { name: "doc-blocks", scenario: "demo", open: async (page) => (await choose(page, "Data model"), await page.getByRole("button", { name: "Add a block" }).click()) },
  { name: "doc-link-menu", scenario: "demo", open: async (page) => (await choose(page, "Journal"), await page.getByRole("textbox", { name: "Text", exact: true }).click(), await page.keyboard.type(" [[ex")) },
  { name: "doc-history", scenario: "demo", open: async (page) => (await choose(page, "Data model"), await page.getByRole("button", { name: "Older versions" }).click()) },
  { name: "docs-empty", scenario: "empty", open: (page) => page.getByRole("button", { name: "Docs", exact: true }).click() },
  { name: "graph", scenario: "demo", open: (page) => page.getByRole("button", { name: "Graph", exact: true }).click() },
  { name: "graph-selected", scenario: "demo", open: async (page) => (await choose(page, "Data model"), await page.getByRole("button", { name: "Open graph" }).click()) },
  { name: "graph-stress", scenario: "stress", width: 1024, open: (page) => page.getByRole("button", { name: "Graph", exact: true }).click() },
  { name: "graph-empty", scenario: "empty", open: (page) => page.getByRole("button", { name: "Graph", exact: true }).click() },
  { name: "tag", scenario: "demo", open: (page) => choose(page, "database") },
  { name: "palette-text", scenario: "demo", open: async (page) => (await press(page, "Control+KeyK"), await page.keyboard.type("ภาษาไทย")) },
  { name: "filter", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "3"), await press(page, "f"), await page.keyboard.type("prio"), await press(page, "Enter")) },
  { name: "display", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "3"), await page.getByRole("button", { name: "Display" }).click()) },
  { name: "due-date", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "3"), await press(page, "j", "d")) },
  { name: "repeat", scenario: "demo", open: async (page) => (await openPlace(page, "Chores", "3"), await press(page, "j", "r")) },
  { name: "time", scenario: "demo", open: (page) => openTime(page) },
  { name: "time-1024", scenario: "demo", width: 1024, open: (page) => openTime(page) },
  { name: "time-empty", scenario: "space", open: (page) => openTime(page) },
  { name: "time-add", scenario: "demo", open: async (page) => (await choose(page, "Write SQLite"), await page.getByRole("button", { name: "Add time" }).click()) },
  { name: "chat", scenario: "demo", open: openChat },
  { name: "chat-empty", scenario: "empty", open: openChat },
  { name: "chat-stress", scenario: "stress", width: 1024, open: openChat },
  { name: "chat-many", scenario: "notes", open: openChat },
  { name: "chat-menu", scenario: "demo", open: async (page) => (await openChat(page), await page.locator("[data-note]").nth(1).click({ button: "right" })) },
  { name: "chat-to-task", scenario: "demo", open: async (page) => (await openChat(page), await page.locator("[data-note]").nth(1).press("t")) },
  { name: "capture-task", scenario: "demo", open: (page) => capture(page, "Buy a backup SSD before 31 Dec 5pm !high #home") },
  { name: "capture-note", scenario: "demo", open: (page) => capture(page, "ไอเดีย: ทำหน้าสรุปงานที่เสร็จในแต่ละสัปดาห์ #ux") },
  { name: "capture-stress", scenario: "stress", width: 1024, open: (page) => capture(page, "ส่งรายงานการย้ายห้องทำงานเก่าไปยังอาคารใหม่ รวมถึงระบบไฟฟ้า โต๊ะช่าง และรายชื่อคนที่ถือกุญแจ ทุกวันศุกร์ ด่วน #สวนหลังบ้าน #a-very-long-tag-name-that-does-not-want-to-end") },
  { name: "capture-window", scenario: "demo&window=capture", width: 704, height: 620, open: (page) => page.getByRole("textbox").fill("Call the bank tomorrow at 10 #home") },
  { name: "capture-window-date", scenario: "demo&window=capture", width: 704, height: 620, open: async (page) => (await page.getByRole("textbox").fill("Call the bank tomorrow at 10"), await page.getByRole("button", { name: /Due date/ }).click()) },
  { name: "agent-today", scenario: "agent" },
  { name: "agent-today-1024", scenario: "agent", width: 1024 },
  { name: "agent-today-ask", scenario: "agent", open: (page) => page.getByRole("radio", { name: "Ask", exact: true }).click() },
  { name: "agent-today-stopped", scenario: "agent-left" },
  { name: "agent-board", scenario: "agent", open: (page) => openPlace(page, "ProjTracker", "2") },
  { name: "agent-board-1024", scenario: "agent", width: 1024, open: async (page) => (await choose(page, "ProjTracker"), await press(page, "2")) },
  { name: "agent-list", scenario: "agent", open: (page) => openPlace(page, "ProjTracker", "3") },
  { name: "agent-calendar", scenario: "agent", open: (page) => openPlace(page, "ProjTracker", "4") },
  { name: "agent-timeline", scenario: "agent", open: (page) => openPlace(page, "ProjTracker", "5") },
  { name: "agent-task", scenario: "agent", open: async (page) => (await choose(page, "Write SQLite"), await openConversation(page, "What is missing")) },
  { name: "agent-task-bar", scenario: "agent", open: (page) => choose(page, "Write SQLite") },
  { name: "agent-doc", scenario: "agent", open: async (page) => (await choose(page, "Data model"), await page.getByRole("button", { name: "Keep", exact: true }).scrollIntoViewIfNeeded()) },
  { name: "agent-graph", scenario: "agent", open: async (page) => (await choose(page, "Backup guide"), await page.getByRole("button", { name: "Open graph" }).click()) },
  { name: "agent-chat", scenario: "agent", open: async (page) => (await openChat(page), await page.getByRole("radio", { name: "Ask the agent" }).click()) },
  { name: "agent-chat-1024", scenario: "agent", width: 1024, open: openChat },
  { name: "agent-chat-only", scenario: "agent", open: async (page) => (await openChat(page), await page.getByRole("radio", { name: "Agent", exact: true }).click()) },
  { name: "agent-panel-empty", scenario: "demo", open: async (page) => (await openPlace(page, "ProjTracker", "2"), await press(page, "Control+KeyJ")) },
  { name: "agent-panel-large", scenario: "agent", open: async (page) => (await openPlace(page, "ProjTracker", "2"), await openConversation(page, "Read my docs"), await page.getByRole("button", { name: "Make it larger" }).click()) },
  { name: "agent-panel-beside", scenario: "agent", open: async (page) => (await openPlace(page, "ProjTracker", "3"), await openPanel(page), await openConversation(page, "Draft Backup guide")) },
  { name: "agent-scope", scenario: "agent", open: async (page) => (await openPlace(page, "ProjTracker", "2"), await page.getByRole("button", { name: /It can see/ }).click()) },
  { name: "agent-no-tools", scenario: "agent-no-tools", open: (page) => askHere(page, "What is late?", "Chat without tools") },
  { name: "agent-offline", scenario: "agent-offline", open: (page) => askHere(page, "What is late?", "Open Settings") },
  { name: "agent-no-model", scenario: "agent-no-model", open: (page) => askHere(page, "What is late?", "Open Settings") },
  { name: "agent-out-of-date", scenario: "agent-left", open: async (page) => (await openPlace(page, "ProjTracker", "2"), await openConversation(page, "Move my overdue")) },
  { name: "settings-agent", scenario: "agent", open: async (page) => (await openSettings(page), await page.locator("#agent-settings").scrollIntoViewIfNeeded()) },
  { name: "settings-agent-cloud", scenario: "agent", open: async (page) => (await openSettings(page), await page.getByRole("radio", { name: "Cloud" }).click(), await page.getByText("are sent to").first().waitFor()) },
  { name: "capture-key", scenario: "key-taken", open: async (page) => (await openSettings(page), await page.getByRole("button", { name: "Dismiss" }).click()) },
  { name: "statuses", scenario: "demo", open: (page) => openSetup(page, "Statuses") },
  { name: "fields", scenario: "demo", open: (page) => openSetup(page, "Custom fields") },
  { name: "trash", scenario: "demo", open: deleteSome },
  { name: "trash-empty", scenario: "demo", open: (page) => page.getByRole("button", { name: "Trash", exact: true }).click() },
  { name: "new-task", scenario: "demo", open: async (page) => (await press(page, "c"), await page.keyboard.type("Call the bank")) },
  { name: "palette-search", scenario: "demo", open: async (page) => (await press(page, "Control+KeyK"), await page.keyboard.type("do")) },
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
  await page.getByRole("button", { name: "Settings", exact: true }).click();
}
async function choose(page: Page, text: string) {
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
}
async function openChat(page: Page) {
  await page.getByRole("button", { name: "Chat", exact: true }).click();
}
async function capture(page: Page, text: string) {
  await page.keyboard.press("n");
  await page.getByRole("textbox", { name: "Write a note or a task" }).fill(text);
}
async function openTime(page: Page) {
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type("time");
  await page.getByRole("option", { name: "Time", exact: true }).click();
}
async function press(page: Page, ...keys: string[]) {
  for (const key of keys) await page.keyboard.press(key);
}
async function openPlace(page: Page, name: string, view?: string) {
  await page.getByRole("navigation").getByRole("button", { name, exact: true }).click();
  if (view) await page.keyboard.press(view);
}
async function openPanel(page: Page) {
  await page.locator("[data-task]").filter({ hasText: "Write SQLite" }).click();
  await expect(page.getByRole("complementary", { name: "Write SQLite migrations" })).toBeVisible();
}
async function openLongList(page: Page) {
  await choose(page, "electrics benches");
  await page.keyboard.press("2");
}
async function makeList(page: Page) {
  await openPlace(page, "Personal");
  await page.getByRole("main").getByRole("button", { name: "Create list" }).click();
  await page.keyboard.type("Errands");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tab", { name: "Errands" })).toBeVisible();
  await page.keyboard.press("3");
}
async function openSetup(page: Page, item: string) {
  await page.getByRole("navigation").getByRole("button", { name: "Personal", exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: item }).click();
}
async function deleteSome(page: Page) {
  for (const name of ["Reading list", "Home"]) {
    await page.getByRole("navigation").getByRole("button", { name, exact: true }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  }
  await page.getByRole("button", { name: "Trash", exact: true }).click();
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

async function openConversation(page: Page, name: string) {
  await press(page, "Control+KeyJ");
  await page.getByRole("button", { name: "Conversations" }).click();
  await page.getByRole("menuitem", { name: new RegExp(name) }).click();
  await page.locator("[data-agent-panel] [data-run]").first().waitFor();
}

async function askHere(page: Page, text: string, then: string) {
  await openPlace(page, "ProjTracker", "2");
  await page.getByRole("textbox", { name: "Tell the agent what to do" }).fill(text);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: then }).waitFor();
}
