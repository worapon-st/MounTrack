// Drives the real app: Rust, SQLite and the real window. The other browser tests
// use a fake, so this is the only one that proves data survives a restart.
// Everything it writes goes to a temporary folder.
import { spawnSync } from "node:child_process";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { expect } from "@playwright/test";
import { fakeOllama } from "./fake-ollama.mjs";
import { realApp } from "./real-app.mjs";

const run = (command, cwd) => {
  const { status } = spawnSync(command, { cwd, shell: true, stdio: "inherit" });
  if (status !== 0) process.exit(1);
};
if (!process.argv.includes("--no-build")) {
  run("npx vite build --logLevel warn");
  run("cargo build --quiet --features tauri/custom-protocol", "src-tauri");
}

const { folder: scratch, launch, cleanUp } = await realApp("debug");

async function dataSurvivesARestart() {
  const first = await launch("restart");
  await first.page.getByRole("button", { name: "Create your first space" }).last().click();
  await first.page.getByLabel("Name").fill("บ้านและสวน");
  await first.page.keyboard.press("Enter");
  await expect(first.page.getByRole("tab", { name: "บ้านและสวน" })).toBeVisible();
  await first.page.getByRole("button", { name: "Use the light theme" }).click();
  await first.close();

  const second = await launch("restart");
  const { page } = second;
  await expect(page.getByRole("navigation").getByRole("button", { name: "บ้านและสวน" })).toBeVisible();
  await expect(page.getByRole("tab", { selected: true })).toHaveText("บ้านและสวน");
  await expect(page.getByRole("tab")).toHaveCount(2);
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.screenshot({ path: "shots/real-app.png" });
  await second.close();
  return `window ready in ${first.seconds.toFixed(1)}s, then ${second.seconds.toFixed(1)}s (debug build)`;
}

async function aDamagedDatabaseIsExplainedKeptAndRecovered() {
  const file = join(scratch, "damaged", "workbench.db");
  await mkdir(join(scratch, "damaged"), { recursive: true });
  const content = "This is not a database. It must not be overwritten by the app.";
  await writeFile(file, content);
  const app = await launch("damaged");
  await expect(app.page.getByRole("alert")).toContainText("could not be opened");
  await app.page.screenshot({ path: "shots/real-app-damaged.png" });
  await app.page.getByRole("button", { name: "Try again" }).click();
  await expect(app.page.getByRole("alert")).toBeVisible();
  expect(await readFile(file, "utf8")).toBe(content);

  await rename(file, `${file}.moved`);
  await app.page.getByRole("button", { name: "Try again" }).click();
  await expect(app.page.getByRole("button", { name: "Create your first space" }).last()).toBeVisible();
  await app.close();
  return "error shown, file untouched, recovered without a restart";
}

async function aLostDatabaseComesBackFromABackup() {
  const file = join(scratch, "lost", "workbench.db");
  const first = await launch("lost");
  await first.page.getByRole("button", { name: "Create your first space" }).last().click();
  await first.page.getByLabel("Name").fill("Personal");
  await first.page.keyboard.press("Enter");
  await expect(first.page.getByRole("tab", { name: "Personal" })).toBeVisible();
  await first.close();

  // Starting makes the copy that has the space in it.
  const second = await launch("lost");
  await second.page.getByRole("button", { name: "Settings" }).click();
  await expect(second.page.getByRole("button", { name: /^Restore Today/ })).toHaveCount(2);
  await second.close();
  await writeFile(file, "Overwritten by accident.");

  const third = await launch("lost");
  await third.page.getByRole("button", { name: /^Restore Today/ }).first().click();
  await third.page.getByRole("button", { name: "Replace my data" }).click();
  await expect(third.page.getByRole("navigation").getByRole("button", { name: "Personal" })).toBeVisible();
  await third.close();
  return "copied on start, damaged, restored in the window";
}

/** By hand, on the board: cards dragged with the mouse, between columns and inside one, and one moved with the keys. */
async function theOrderICreatedSurvivesARestart() {
  const first = await launch("order");
  const { page } = first;
  const { keyboard, mouse } = page;
  await page.getByRole("button", { name: "Create your first space" }).last().click();
  await keyboard.type("Home");
  await keyboard.press("Enter");
  await page.getByRole("main").getByRole("button", { name: "Create list" }).click();
  await keyboard.type("Garden");
  await keyboard.press("Enter");
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Garden");
  const titles = ["Dig", "Sow", "Water", "Weed", "Harvest"];
  for (const title of titles) {
    await keyboard.press("c");
    await expect(page.getByRole("dialog", { name: "New task" })).toBeVisible();
    await keyboard.type(title);
    await keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "New task" })).toBeHidden();
  }

  const columns = (on) =>
    on.locator("[data-column]").evaluateAll((all) =>
      all.map((column) =>
        [...column.querySelectorAll("[data-task]")]
          .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
          .map((card) => card.querySelector("p")?.textContent),
      ),
    );
  await expect.poll(() => columns(page)).toEqual([titles, [], [], []]);

  const drag = async (title, to) => {
    const from = await page.locator("[data-task]").filter({ hasText: title }).boundingBox();
    const goal = await to.boundingBox();
    await mouse.move(from.x + 40, from.y + from.height / 2);
    await mouse.down();
    await mouse.move(from.x + 60, from.y + from.height / 2 + 12, { steps: 4 });
    await mouse.move(goal.x + 60, goal.y + 6, { steps: 8 });
    await mouse.up();
  };
  await drag("Harvest", page.locator("[data-task]").filter({ hasText: "Sow" }));
  await expect.poll(() => columns(page)).toEqual([["Dig", "Harvest", "Sow", "Water", "Weed"], [], [], []]);
  await drag("Water", page.locator("[data-column]").nth(1).locator("[data-cards]"));
  await expect.poll(async () => (await columns(page))[1]).toEqual(["Water"]);
  await page.locator("[data-task]").filter({ hasText: "Weed" }).focus();
  await keyboard.press("Control+ArrowUp");
  const wanted = [["Dig", "Harvest", "Weed", "Sow"], ["Water"], [], []];
  await expect.poll(() => columns(page)).toEqual(wanted);

  // A description is not among the tasks in memory, so the open panel has to hear about each change.
  await page.locator("[data-task]").filter({ hasText: "Dig" }).focus();
  await keyboard.press("Enter");
  const description = page.getByRole("complementary", { name: "Dig" }).getByRole("textbox", { name: "Description" });
  await description.fill("ขุดดินก่อนฝนตก");
  await page.getByRole("complementary", { name: "Dig" }).getByRole("button", { name: /^Status/ }).focus();
  await keyboard.press("Control+KeyZ");
  await expect(description).toHaveText("");
  await keyboard.press("Control+Shift+KeyZ");
  await expect(description).toHaveText("ขุดดินก่อนฝนตก");
  await first.close();

  const second = await launch("order");
  await expect.poll(() => columns(second.page)).toEqual(wanted);
  await second.page.locator("[data-task]").filter({ hasText: "Dig" }).click();
  await expect(second.page.getByRole("textbox", { name: "Description" })).toHaveText("ขุดดินก่อนฝนตก");
  await second.page.screenshot({ path: "shots/real-app-board.png" });
  await second.page.getByRole("textbox", { name: "Description" }).click();
  await second.page.keyboard.press("Control+End");
  await second.page.keyboard.type(" and then rest");
  await second.closeFromOutside();

  const third = await launch("order");
  await third.page.locator("[data-task]").filter({ hasText: "Dig" }).click();
  await expect(third.page.getByRole("textbox", { name: "Description" })).toHaveText("ขุดดินก่อนฝนตก and then rest");
  await third.close();
  return "cards were where I put them, and text typed just before closing was saved";
}

/** A doc links to a task. The task is renamed and the app restarted. Then everything is exported. */
async function aLinkSurvivesARenameAndARestart() {
  const first = await launch("docs");
  const { page } = first;
  const { keyboard } = page;
  const text = (on) => on.getByRole("textbox", { name: "Text", exact: true });
  await page.getByRole("button", { name: "Create your first space" }).last().click();
  await keyboard.type("Home");
  await keyboard.press("Enter");
  await page.getByRole("main").getByRole("button", { name: "Create list" }).click();
  await keyboard.type("Garden");
  await keyboard.press("Enter");
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Garden");
  await keyboard.press("c");
  await expect(page.getByRole("dialog", { name: "New task" })).toBeVisible();
  await keyboard.type("Dig");
  await keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "New task" })).toBeHidden();

  await page.getByRole("navigation").getByRole("button", { name: "Docs", exact: true }).click();
  await page.getByRole("button", { name: "Create doc", exact: true }).first().click();
  await expect(page.getByRole("textbox", { name: "Title" })).toBeFocused();
  await keyboard.type("Plan");
  await keyboard.press("Enter");
  await text(page).click();
  await keyboard.type("ก่อนฝนตกทุกครั้งควรสำรองข้อมูลและกู้คืนเสมอ [[dig");
  await expect(page.getByRole("option", { name: "Dig Garden" })).toBeVisible();
  await keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await text(page).getByRole("button", { name: "Dig" }).click();
  const title = page.getByRole("main").getByRole("textbox", { name: "Title" });
  await expect(title).toHaveValue("Dig");
  await title.fill("Dig: the pond");
  await title.press("Enter");
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Dig: the pond");
  await first.close();

  const second = await launch("docs");
  const again = second.page;
  await expect(again.getByRole("tab", { selected: true })).toHaveText("Dig: the pond");
  const backlink = again.getByRole("main").getByRole("button", { name: /^Plan .*Dig: the pond/ });
  await expect(backlink).toBeVisible();
  await again.keyboard.press("Control+KeyK");
  await again.keyboard.type("กู้คืน");
  await again.getByRole("option", { name: /Plan.*สำรองข้อมูลและกู้คืนเสมอ/ }).click();
  await expect(text(again).getByRole("button", { name: "Dig: the pond" })).toBeVisible();
  await again.screenshot({ path: "shots/real-app-doc.png" });

  // The window asks Windows for a folder, which a test cannot answer. So this asks Rust directly.
  const into = join(scratch, "exported");
  await mkdir(into);
  const { folder } = await again.evaluate((path) => window.__TAURI_INTERNALS__.invoke("export_files", { folder: path }), into);
  const files = (await readdir(folder, { recursive: true })).filter((file) => file.endsWith(".md"));
  const names = files.map((file) => basename(file, ".md"));
  const links = [];
  for (const file of files) links.push(...(await readFile(join(folder, file), "utf8")).matchAll(/\[\[([^\]|\\]+)/g));
  expect(links.length).toBeGreaterThan(0);
  for (const [, name] of links) expect(names.filter((other) => other === name), `files for [[${name}]]`).toHaveLength(1);
  await second.close();
  return `the link shows the new name, Thai was found, and exported links lead to one file each (${links.length})`;
}

/** The timer keeps counting while the app is closed, and what it counted is kept once it stops. */
async function aRunningTimerSurvivesARestart() {
  const first = await launch("timer");
  const { keyboard } = first.page;
  await first.page.getByRole("button", { name: "Create your first space" }).last().click();
  await keyboard.type("Home");
  await keyboard.press("Enter");
  await first.page.getByRole("main").getByRole("button", { name: "Create list" }).click();
  await keyboard.type("Garden");
  await keyboard.press("Enter");
  await expect(first.page.getByRole("tab", { selected: true })).toHaveText("Garden");
  await keyboard.press("c");
  await expect(first.page.getByRole("dialog", { name: "New task" })).toBeVisible();
  await keyboard.type("Dig");
  await keyboard.press("Enter");
  await expect(first.page.getByRole("dialog", { name: "New task" })).toBeHidden();
  await first.page.locator("[data-task]").filter({ hasText: "Dig" }).focus();
  await keyboard.press("w");

  const timer = (on) => on.getByRole("navigation", { name: "Main" }).getByRole("group", { name: "Timer" });
  const clock = async (on) => {
    const [, hours, minutes, seconds] = (await timer(on).textContent()).match(/^(?:(\d+):)?(\d+):(\d\d)/);
    return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds);
  };
  await expect(timer(first.page)).toContainText("Dig");
  await expect.poll(() => clock(first.page)).toBeGreaterThan(0);
  await first.page.locator("[data-task]").filter({ hasText: "Dig" }).focus();
  await keyboard.press("Control+Enter");
  await first.page.getByRole("textbox", { name: "Write a comment" }).fill("ดินแข็งมาก");
  await keyboard.press("Enter");
  await expect(first.page.locator("[data-comment]")).toContainText("ดินแข็งมาก");
  const started = Date.now() - (await clock(first.page)) * 1000;
  await first.close();
  await new Promise((resolve) => setTimeout(resolve, 4_000));

  const second = await launch("timer");
  await expect(timer(second.page)).toContainText("Dig");
  const [shown, real] = [await clock(second.page), (Date.now() - started) / 1000];
  expect(real).toBeGreaterThan(5);
  expect(Math.abs(shown - real), `shown ${shown}s, really ${real}s`).toBeLessThan(2);
  await second.page.screenshot({ path: "shots/real-app-timer.png" });
  await timer(second.page).getByRole("button", { name: "Stop the timer" }).click();
  await expect(timer(second.page)).toBeHidden();
  const activity = second.page.getByRole("list", { name: "Activity" }).locator(":scope > li");
  await expect(activity).toHaveText([/Created/, /Started the timer/, /ดินแข็งมาก/, /Stopped the timer after/]);
  await second.page.screenshot({ path: "shots/real-app-activity.png" });
  await second.close();

  const third = await launch("timer");
  await expect(third.page.getByRole("tab", { selected: true })).toBeVisible();
  await expect(timer(third.page)).toBeHidden();
  await expect(third.page.getByRole("button", { name: "Start the timer: 1m" })).toBeVisible();
  await third.close();
  return `it showed ${shown}s after a restart, ${real.toFixed(1)}s after it began, and stayed stopped once stopped`;
}

/** A model on this computer reads, suggests and is stopped. Nothing changes until I approve, and a run that was cut off waits for me. */
async function theAgentOnlySuggestsAndARunSurvivesARestart() {
  let hangs = false;
  const seen = [];
  const model = await fakeOllama((messages) => {
    seen.push(messages);
    const request = messages.findLast(({ role }) => role === "user").content;
    const results = messages.slice(messages.findLastIndex(({ role }) => role === "user") + 1).filter(({ role }) => role === "tool");
    if (hangs) return null;
    if (!request.includes("Move")) return { text: "All is well." };
    if (results.length === 0) return { use: "list_tasks", input: {} };
    const id = /[0-9a-f]{8}-[0-9a-f-]{27}/.exec(results[0].content)?.[0];
    if (results.length === 1) return { use: "update_task", input: { id, due: "2031-05-06", reason: "That day is free." } };
    return { text: "I suggested **one** new date." };
  });
  const first = await launch("agent");
  const { page } = first;
  const { keyboard } = page;
  await page.getByRole("button", { name: "Create your first space" }).last().click();
  await keyboard.type("Home");
  await keyboard.press("Enter");
  await page.getByRole("main").getByRole("button", { name: "Create list" }).click();
  await keyboard.type("Garden");
  await keyboard.press("Enter");
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Garden");
  await keyboard.press("c");
  await expect(page.getByRole("dialog", { name: "New task" })).toBeVisible();
  await keyboard.type("Dig");
  await keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "New task" })).toBeHidden();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("textbox", { name: "Address" }).fill(model.url);
  await keyboard.press("Enter");
  await page.getByRole("button", { name: "Find models" }).click();
  await page.getByRole("option", { name: "fake:1b" }).click();
  await expect(page.getByRole("textbox", { name: "Model" })).toHaveValue("fake:1b");

  const panel = page.locator("[data-agent-panel]");
  const card = page.locator("[data-task]").filter({ hasText: "Dig" });
  const ask = page.getByRole("textbox", { name: "Tell the agent what to do" });
  await page.getByRole("tab", { name: "Garden" }).click();
  await ask.fill("Move Dig to a free day");
  await keyboard.press("Enter");
  await expect(panel.getByText("I suggested one new date.")).toBeVisible();
  const stored = () => page.evaluate(() => window.__TAURI_INTERNALS__.invoke("load_tasks")).then((all) => JSON.stringify(all));
  expect(await stored(), "nothing is written before I approve").not.toContain("2031-05-06");
  await page.screenshot({ path: "shots/real-app-agent.png" });
  await card.getByRole("button", { name: /^Approve/ }).click();
  await expect.poll(stored).toContain("2031-05-06");

  hangs = true;
  await ask.fill("Think for a long time");
  await keyboard.press("Enter");
  const last = panel.locator("[data-run]").last();
  await expect(last.getByText("Let me see")).toBeVisible();
  const asked = Date.now();
  await last.getByRole("button", { name: "Stop" }).click();
  await expect(last.getByText(/Stopped after/)).toBeVisible();
  const stopped = Date.now() - asked;
  expect(stopped, "Stop takes effect at once").toBeLessThan(1000);

  await ask.fill("And once more");
  await keyboard.press("Enter");
  await expect(panel.locator("[data-run]").last().getByText("Let me see")).toBeVisible();
  await first.close();

  hangs = false;
  const requests = seen.length;
  const second = await launch("agent");
  await second.page.getByRole("button", { name: "Today", exact: true }).click();
  const left = second.page.getByRole("region", { name: "The agent stopped" });
  await expect(left).toContainText("The app was closed before this was finished.");
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  expect(seen.length, "nothing goes on by itself").toBe(requests);
  await left.getByRole("button", { name: "Continue" }).click();
  await expect(left).toBeHidden();
  await second.page.keyboard.press("Control+KeyJ");
  await second.page.getByRole("button", { name: "Conversations" }).click();
  await second.page.getByRole("menuitem", { name: "Move Dig" }).click();
  await expect(second.page.locator("[data-run]").last().getByText("All is well.")).toBeVisible();
  await second.close();
  model.close();
  return `one date was suggested, written only once approved, a run stopped in ${stopped} ms, and one that was cut off went on when asked`;
}

/** Presses keys the way a keyboard does, for the whole computer. Answers with the moment it did. */
function pressForReal(...codes) {
  const script = `
    Add-Type -Namespace W -Name K -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);'
    $at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    foreach ($k in ${codes.join(",")}) { [W.K]::keybd_event($k, 0, 0, [UIntPtr]::Zero) }
    foreach ($k in ${codes.toReversed().join(",")}) { [W.K]::keybd_event($k, 0, 2, [UIntPtr]::Zero) }
    $at`;
  const { stdout, stderr } = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8" });
  const at = Number(stdout.trim());
  if (!at) throw new Error(`The keys could not be pressed. ${stderr}`);
  return at;
}
const [CTRL, ALT, SHIFT, F10, F11] = [0x11, 0x12, 0x10, 0x79, 0x7a];

/** The key works while the app is minimised, the note arrives, and a second program with the same key says so. */
async function aKeyCapturesANoteFromAnotherProgram() {
  const app = await launch("capture", { captureKey: "Ctrl+Alt+Shift+F11" });
  const { page } = app;
  const ask = (command, args = { label: "capture" }) => page.evaluate(([name, more]) => window.__TAURI_INTERNALS__.invoke(name, more), [command, args]);
  const small = await app.captureWindow();
  const field = small.getByRole("textbox", { name: "Write a note or a task" });
  await expect(field).toBeAttached();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await ask("plugin:window|minimize", { label: "main" });

  const capture = async (keys, text) => {
    const pressed = pressForReal(...keys);
    await expect.poll(() => ask("plugin:window|is_visible"), { intervals: [20], message: "the key opens the window" }).toBe(true);
    await expect.poll(() => ask("plugin:window|is_focused"), { intervals: [20], message: "the window can be typed in" }).toBe(true);
    await expect(field).toBeFocused();
    const opened = Date.now() - pressed;
    await small.keyboard.type(text);
    if (keys.includes(F11)) await small.screenshot({ path: "shots/real-app-capture.png" });
    await small.keyboard.press("Enter");
    await expect.poll(() => ask("plugin:window|is_visible"), { intervals: [20], message: "the window goes away" }).toBe(false);
    return { opened, all: Date.now() - pressed };
  };
  const first = await capture([CTRL, ALT, SHIFT, F11], "ความคิดจากโปรแกรมอื่น #idea");
  await expect(page.locator("[data-note]")).toHaveText(/ความคิดจากโปรแกรมอื่น/);
  expect(first.all, "a note from another program within 3 seconds").toBeLessThan(3000);

  // Escape puts it away, and what was written waits.
  pressForReal(CTRL, ALT, SHIFT, F11);
  await expect.poll(() => ask("plugin:window|is_visible"), { intervals: [20] }).toBe(true);
  await field.fill("half");
  await small.keyboard.press("Escape");
  await expect.poll(() => ask("plugin:window|is_visible"), { intervals: [20] }).toBe(false);
  await expect(field).toHaveValue("half");
  await field.fill("");

  // Other keys, chosen in Settings.
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Change keys" }).click();
  await page.keyboard.press("Control+Alt+Shift+F10");
  await expect(page.getByText("F10", { exact: true })).toBeVisible();

  const other = await launch("capture-other", { captureKey: "Ctrl+Alt+Shift+F10" });
  await expect(other.page.getByRole("alert")).toContainText("Another program already uses Ctrl + Alt + Shift + F10");
  await other.close();

  await page.getByRole("button", { name: "Chat", exact: true }).click();
  const second = await capture([CTRL, ALT, SHIFT, F10], "With the new keys");
  await expect(page.locator("[data-note]")).toHaveCount(2);
  await app.close();
  return `open after ${first.opened} and ${second.opened} ms, note kept after ${first.all} and ${second.all} ms, a taken key is explained`;
}

let failed = false;
const scenarios = [
  dataSurvivesARestart,
  theOrderICreatedSurvivesARestart,
  aLinkSurvivesARenameAndARestart,
  aRunningTimerSurvivesARestart,
  theAgentOnlySuggestsAndARunSurvivesARestart,
  aDamagedDatabaseIsExplainedKeptAndRecovered,
  aLostDatabaseComesBackFromABackup,
];
// This one needs the keyboard of the whole computer and its windows in front, so it runs alone.
const alone = [aKeyCapturesANoteFromAnotherProgram];
const only = process.argv.find((argument) => argument.startsWith("--only="))?.slice(7);
const chosen = (list) => list.filter((scenario) => !only || scenario.name.includes(only));
const runAll = async (waiting) => {
  for (let scenario = waiting.shift(); scenario; scenario = waiting.shift()) {
    try {
      console.log(`pass  ${scenario.name}: ${await scenario()}`);
    } catch (error) {
      failed = true;
      console.log(`FAIL  ${scenario.name}\n${error.stack}`);
    }
  }
};
// Every window is a browser of its own, so more than three at once is too much for a small computer.
const together = chosen(scenarios);
await Promise.all([1, 2, 3].map(() => runAll(together)));
await runAll(chosen(alone));
await cleanUp();
process.exit(failed ? 1 : 0);
