// Drives the real app: Rust, SQLite and the real window. The other browser tests
// use a fake, so this is the only one that proves data survives a restart.
// Everything it writes goes to a temporary folder.
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";

const run = (command, cwd) => {
  const { status } = spawnSync(command, { cwd, shell: true, stdio: "inherit" });
  if (status !== 0) process.exit(1);
};
run("npx vite build --logLevel warn");
run("cargo build --quiet --features tauri/custom-protocol", "src-tauri");

const exe = join("src-tauri", "target", "debug", process.platform === "win32" ? "workbench.exe" : "workbench");
const scratch = await mkdtemp(join(tmpdir(), "workbench-e2e-"));
const running = new Set();

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

async function launch(name) {
  const port = await freePort();
  const started = performance.now();
  const child = spawn(exe, {
    stdio: "ignore",
    env: {
      ...process.env,
      WORKBENCH_DATA_DIR: join(scratch, name),
      WEBVIEW2_USER_DATA_FOLDER: join(scratch, `${name}-webview`),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
    },
  });
  running.add(child);
  const exited = new Promise((resolve) => child.on("exit", (code) => (running.delete(child), resolve(code))));

  let browser;
  await expect
    .poll(async () => (browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null)) !== null, { timeout: 20_000 })
    .toBe(true);
  const [context] = browser.contexts();
  const page = context.pages()[0] ?? (await context.waitForEvent("page"));
  await expect(page.getByRole("heading").first()).toBeVisible();
  const isVisible = () => page.evaluate(() => window.__TAURI_INTERNALS__.invoke("plugin:window|is_visible", { label: "main" }));
  await expect.poll(isVisible, { timeout: 10_000, intervals: [50] }).toBe(true);
  const seconds = (performance.now() - started) / 1000;

  const close = async () => {
    // The window goes away under the click, so the click itself may not report back.
    await page.getByRole("button", { name: "Close Workbench" }).click({ timeout: 3_000 }).catch(() => undefined);
    const code = await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 8_000, "still running"))]);
    expect(code, "the close button should quit the app").toBe(0);
    await browser.close().catch(() => undefined);
  };
  return { page, close, seconds };
}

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

let failed = false;
await Promise.all(
  [dataSurvivesARestart, aDamagedDatabaseIsExplainedKeptAndRecovered, aLostDatabaseComesBackFromABackup].map(async (scenario) => {
    try {
      console.log(`pass  ${scenario.name}: ${await scenario()}`);
    } catch (error) {
      failed = true;
      console.log(`FAIL  ${scenario.name}\n${error.stack}`);
    }
  }),
);
for (const child of running) child.kill();
await new Promise((resolve) => setTimeout(resolve, 500));
await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch((error) =>
  console.log(`Left behind ${scratch}: ${error.message}`),
);
process.exit(failed ? 1 : 0);
