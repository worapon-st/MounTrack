// Starts the real app, Rust, SQLite and window, so a script can drive it.
// Its data always goes to a temporary folder.
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect } from "@playwright/test";

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/**
 * `launch(name)` keeps its data in `folder`/`name`, so the same name starts the same app again.
 * Without `captureKey` the app takes no key from the whole computer.
 */
export async function realApp(build) {
  const exe = join("src-tauri", "target", build, process.platform === "win32" ? "workbench.exe" : "workbench");
  const folder = await mkdtemp(join(tmpdir(), "workbench-e2e-"));
  const running = new Set();

  async function launch(name, { captureKey = "" } = {}) {
    const port = await freePort();
    const started = Date.now();
    const child = spawn(exe, {
      stdio: "ignore",
      env: {
        ...process.env,
        WORKBENCH_DATA_DIR: join(folder, name),
        WORKBENCH_CAPTURE_KEY: captureKey,
        WEBVIEW2_USER_DATA_FOLDER: join(folder, `${name}-webview`),
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
      },
    });
    running.add(child);
    const exited = new Promise((resolve) => child.on("exit", (code) => (running.delete(child), resolve(code))));

    let browser;
    await expect
      .poll(async () => (browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null)) !== null, {
        timeout: 20_000,
        intervals: [50],
      })
      .toBe(true);
    const [context] = browser.contexts();
    const isMain = (candidate) => !candidate.url().includes("window=capture");
    const page = context.pages().find(isMain) ?? (await context.waitForEvent("page", isMain));
    await expect(page.getByRole("heading").first()).toBeVisible({ timeout: 20_000 });
    const isVisible = () => page.evaluate(() => window.__TAURI_INTERNALS__.invoke("plugin:window|is_visible", { label: "main" }));
    await expect.poll(isVisible, { timeout: 10_000, intervals: [20] }).toBe(true);
    // The app notes when its data is on screen. Connecting to it takes longer than that.
    const usable = await page.evaluate(() => performance.timeOrigin + (performance.getEntriesByName("usable")[0]?.startTime ?? performance.now()));
    const seconds = (usable - started) / 1000;

    const goAway = async (ask) => {
      // The window goes away under it, so the call itself may not report back.
      const refused = await ask().then(
        () => "",
        (error) => error.message,
      );
      const code = await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 8_000, "still running"))]);
      expect(code, `closing the window should quit the app. ${refused}`).toBe(0);
      await browser.close().catch(() => undefined);
    };
    const close = () => goAway(() => page.getByTitle("Close Workbench").click({ timeout: 3_000 }));
    /** Like Alt+F4 or the taskbar: nothing on the page loses the focus first. */
    const closeFromOutside = () => goAway(() => page.evaluate(() => void window.__TAURI_INTERNALS__.invoke("plugin:window|close", { label: "main" })));
    /** The small window that the key opens. It is made a little after the start. */
    const captureWindow = async () => {
      const find = () => context.pages().find((candidate) => !isMain(candidate));
      await expect.poll(() => find() !== undefined, { timeout: 15_000, intervals: [50] }).toBe(true);
      return find();
    };
    return { page, captureWindow, close, closeFromOutside, seconds };
  }

  async function cleanUp() {
    for (const child of running) child.kill();
    await new Promise((resolve) => setTimeout(resolve, 500));
    await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch((error) =>
      console.log(`Left behind ${folder}: ${error.message}`),
    );
  }
  return { folder, launch, cleanUp };
}
