// Drives the real app: Rust, SQLite and the real window. The other browser tests
// use a fake, so this is the only one that proves data survives a restart.
// Everything it writes goes to a temporary folder.
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { realApp } from "./real-app.mjs";

const run = (command, cwd) => {
  const { status } = spawnSync(command, { cwd, shell: true, stdio: "inherit" });
  if (status !== 0) process.exit(1);
};
run("npx vite build --logLevel warn");
run("cargo build --quiet --features tauri/custom-protocol", "src-tauri");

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
  await expect(description).toHaveValue("");
  await keyboard.press("Control+Shift+KeyZ");
  await expect(description).toHaveValue("ขุดดินก่อนฝนตก");
  await first.close();

  const second = await launch("order");
  await expect.poll(() => columns(second.page)).toEqual(wanted);
  await second.page.locator("[data-task]").filter({ hasText: "Dig" }).click();
  await expect(second.page.getByRole("textbox", { name: "Description" })).toHaveValue("ขุดดินก่อนฝนตก");
  await second.page.screenshot({ path: "shots/real-app-board.png" });
  await second.page.getByRole("textbox", { name: "Description" }).click();
  await second.page.keyboard.press("Control+End");
  await second.page.keyboard.type(" and then rest");
  await second.closeFromOutside();

  const third = await launch("order");
  await third.page.locator("[data-task]").filter({ hasText: "Dig" }).click();
  await expect(third.page.getByRole("textbox", { name: "Description" })).toHaveValue("ขุดดินก่อนฝนตก and then rest");
  await third.close();
  return "cards were where I put them, and text typed just before closing was saved";
}

let failed = false;
await Promise.all(
  [
    dataSurvivesARestart,
    theOrderICreatedSurvivesARestart,
    aDamagedDatabaseIsExplainedKeptAndRecovered,
    aLostDatabaseComesBackFromABackup,
  ].map(async (scenario) => {
    try {
      console.log(`pass  ${scenario.name}: ${await scenario()}`);
    } catch (error) {
      failed = true;
      console.log(`FAIL  ${scenario.name}\n${error.stack}`);
    }
  }),
);
await cleanUp();
process.exit(failed ? 1 : 0);
