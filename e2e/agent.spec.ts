import { expect, test, type Page } from "@playwright/test";

const panel = (page: Page) => page.locator("[data-agent-panel]");
const bar = (page: Page) => page.locator("[data-agent-bar]");
const card = (page: Page, text: string) => page.locator("[data-task]").filter({ hasText: text });
const ask = (page: Page) => page.getByRole("textbox", { name: "Tell the agent what to do" });
const suggestions = (page: Page) => page.getByRole("region", { name: "Suggestions" });

async function openBoard(page: Page, scenario = "demo") {
  await page.goto(`/?scenario=${scenario}`);
  await page.getByRole("navigation").getByRole("button", { name: "ProjTracker", exact: true }).click();
  await page.keyboard.press("2");
  await expect(card(page, "Drag and drop")).toBeVisible();
}
async function choose(page: Page, text: string) {
  await page.keyboard.press("Control+KeyK");
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
}
async function send(page: Page, text: string) {
  await ask(page).fill(text);
  await page.keyboard.press("Enter");
}

test("what the agent wants to change waits in its place until I approve it", async ({ page }) => {
  await openBoard(page);
  await send(page, "Move the overdue tasks");
  await expect(panel(page)).toBeVisible();
  await expect(bar(page)).toBeHidden();
  await expect(panel(page).getByText("all 2 overdue tasks fit")).toBeVisible();
  await expect(panel(page).getByRole("button", { name: /^Worked for/ })).toBeVisible();

  // Nothing changed yet. The new date stands beside the old one.
  await expect(card(page, "Drag and drop")).toContainText("Yesterday");
  await expect(suggestions(page)).toContainText("The agent suggests 2 changes.");
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(bar(page)).toBeVisible();

  await card(page, "Drag and drop").getByRole("button", { name: /^Approve/ }).click();
  await expect(card(page, "Drag and drop")).not.toContainText("Yesterday");
  await expect(suggestions(page)).toContainText("The agent suggests 1 change.");
  await page.keyboard.press("Control+KeyZ");
  await expect(card(page, "Drag and drop")).toContainText("Yesterday");
  await expect(suggestions(page)).toContainText("The agent suggests 2 changes.");
});

test("Reject all leaves everything as it was, and can be taken back", async ({ page }) => {
  await openBoard(page, "agent");
  const before = await page.locator("[data-task]").count();
  await suggestions(page).getByRole("button", { name: "Reject all" }).click();
  await expect(suggestions(page)).toBeHidden();
  await expect(page.locator("[data-task]")).toHaveCount(before);
  await expect(card(page, "Drag and drop")).toContainText("Yesterday");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(suggestions(page)).toContainText("The agent suggests 7 changes.");
});

test("Approve all makes them real, in one step to undo", async ({ page }) => {
  await openBoard(page, "agent");
  await expect(card(page, "Test restoring a backup")).toHaveCount(0);
  await suggestions(page).getByRole("button", { name: "Approve all" }).click();
  await expect(card(page, "Test restoring a backup")).toBeVisible();
  await expect(card(page, "Write SQLite")).toContainText("2 of 7");
  await expect(suggestions(page)).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card(page, "Test restoring a backup")).toHaveCount(0);
  await expect(suggestions(page)).toContainText("The agent suggests 7 changes.");
});

test("a suggestion for a task that I changed is out of date and cannot be approved", async ({ page }) => {
  await openBoard(page, "agent");
  await card(page, "Drag and drop").click();
  const title = page.getByRole("complementary").getByRole("textbox", { name: "Title" });
  await title.fill("Drag and drop everywhere");
  await page.keyboard.press("Enter");
  await expect(card(page, "Drag and drop everywhere")).toContainText("Suggestion out of date");
  await expect(card(page, "Drag and drop everywhere").getByRole("button", { name: /^Approve/ })).toHaveCount(0);
  await expect(page.getByRole("complementary").getByText("You changed the task after this was suggested.")).toBeVisible();
  await suggestions(page).getByRole("button", { name: "Approve all" }).click();
  await expect(card(page, "Drag and drop everywhere")).toContainText("Yesterday");
  await expect(card(page, "Drag and drop everywhere")).toContainText("Suggestion out of date");
});

test("new subtasks stand in the task, and the history says that I approved them", async ({ page }) => {
  await page.goto("/?scenario=agent");
  await choose(page, "Write SQLite");
  const suggested = page.getByRole("list", { name: "Suggested subtasks" }).getByRole("listitem");
  await expect(suggested).toHaveCount(3);
  await page.getByRole("button", { name: "Reject: Test on a copy of the database" }).click();
  await expect(suggested).toHaveCount(2);
  await page.getByRole("button", { name: "Approve all 2" }).click();
  await expect(suggested).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Subtasks 2 of 6" })).toBeVisible();
  await expect(page.getByText(/Index due dates.*You approved it\./)).toBeVisible();
});

test("suggested text stands at the end of the doc, and Keep writes it", async ({ page }) => {
  await page.goto("/?scenario=agent");
  await choose(page, "Data model");
  const text = page.getByRole("group", { name: "Suggested text" });
  await expect(text).toContainText("Back up the database before each migration.");
  const editor = page.getByRole("textbox", { name: "Text", exact: true });
  await expect(editor).not.toContainText("Back up the database");
  await text.getByRole("button", { name: "Keep" }).click();
  await expect(text).toBeHidden();
  await expect(editor).toContainText("Back up the database before each migration.");
});

test("a model without tools offers to talk without them", async ({ page }) => {
  await openBoard(page, "agent-no-tools");
  await send(page, "What is late?");
  await expect(panel(page).getByText(/cannot use tools/)).toBeVisible();
  await panel(page).getByRole("button", { name: "Chat without tools" }).click();
  await expect(panel(page).getByText("I can only talk here")).toBeVisible();
});

test("without a model it says where to choose one, and keeps my words", async ({ page }) => {
  await openBoard(page, "agent-no-model");
  await send(page, "What is late?");
  await expect(bar(page).getByRole("alert")).toContainText("Choose a model in Settings first.");
  await expect(ask(page)).toHaveValue("What is late?");
  await bar(page).getByRole("button", { name: "Open Settings" }).click();
  await page.getByRole("button", { name: "Find models" }).click();
  await page.getByRole("option", { name: "llama3.2:3b" }).click();
  await expect(page.getByRole("textbox", { name: "Model" })).toHaveValue("llama3.2:3b");
});

test("I choose where the agent runs, and a cloud model says what leaves this computer", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const agent = page.locator("#agent-settings");
  await agent.getByRole("radio", { name: "Cloud" }).click();
  await expect(agent.getByRole("status")).toContainText("sent to api.anthropic.com");
  await agent.getByRole("textbox", { name: "Model" }).fill("some-model");
  await page.keyboard.press("Enter");
  await agent.getByLabel("Key", { exact: true }).fill("not-a-real-key");
  await agent.getByRole("button", { name: "Save key" }).click();
  await expect(agent.getByText("A key is saved")).toBeVisible();
  await expect(agent.getByLabel("Key", { exact: true })).toHaveCount(0);

  await page.keyboard.press("Control+KeyJ");
  await expect(panel(page)).toContainText("api.anthropic.com");
  await agent.getByRole("radio", { name: "Local" }).click();
  await expect(panel(page)).not.toContainText("api.anthropic.com");
  await expect(agent.getByRole("textbox", { name: "Model" })).toHaveValue("qwen3:8b");
});

test("what it can see follows the view, and I can take things out", async ({ page }) => {
  await openBoard(page);
  await bar(page).getByRole("button", { name: "It can see: ProjTracker" }).click();
  await page.getByLabel("Can see All docs").click();
  await page.keyboard.press("Escape");
  await choose(page, "Journal");
  await expect(bar(page).getByRole("button", { name: /It can see/ })).toBeVisible();
});

test("Today and Chat both take a request, and Chat shows it between my notes", async ({ page }) => {
  await page.goto("/?scenario=demo");
  await page.getByRole("radio", { name: "Ask", exact: true }).click();
  await page.getByRole("textbox", { name: "Write a note or a task" }).fill("What is open?");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByText(/open tasks here/)).toBeVisible();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.locator("[data-request]")).toHaveCount(1);
  await page.getByRole("radio", { name: "Ask the agent" }).click();
  await send(page, "And what is next?");
  await expect(page.locator("[data-request]")).toHaveCount(2);
  await page.getByRole("radio", { name: "Notes", exact: true }).click();
  await expect(page.locator("[data-request]")).toHaveCount(0);
});

test("a note shows what the agent would make of it", async ({ page }) => {
  await page.goto("/?scenario=agent");
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  const note = page.locator("[data-note]").filter({ hasText: "New task in ProjTracker" });
  await note.getByRole("button", { name: "Approve" }).click();
  await expect(page.locator("[data-note]").filter({ hasText: "New task in ProjTracker" })).toHaveCount(0);
  await expect(page.locator("[data-note]").filter({ hasText: "Make a weekly review page" })).toBeVisible();
});
