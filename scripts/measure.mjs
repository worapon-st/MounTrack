// Times the real app, built for release, with the 10,000 tasks of `npm run seed`.
// It works on a copy in a temporary folder and compares with section 8 of SPEC.md.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { realApp } from "./real-app.mjs";

const seed = join(".dev-data", "seed", "workbench.db");
if (!existsSync(seed)) {
  console.log("There is no test data yet. Run `npm run seed` first.");
  process.exit(1);
}
if (!process.argv.includes("--no-build")) {
  for (const [command, cwd] of [["npx vite build --logLevel warn"], ["cargo build --release --features tauri/custom-protocol", "src-tauri"]]) {
    if (spawnSync(command, { cwd, shell: true, stdio: "inherit" }).status !== 0) process.exit(1);
  }
}

const START = 2000;
const OPEN = 300;
const EDIT = 100;
/** What is there once a view can be used. */
const shown = { Digit1: "[role=group][aria-label=Properties], section[aria-label=Lists]", Digit2: "[data-column] [data-task]", Digit3: "[role=row][data-task]" };
const results = [];
const middle = (times) => times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)];
const note = (name, limit, times) => results.push({ name, limit, times });

const app = await realApp("release");
try {
  await mkdir(join(app.folder, "speed"), { recursive: true });
  await copyFile(seed, join(app.folder, "speed", "workbench.db"));

  // The first start is the coldest: nothing of the window's engine is ready yet.
  const starts = [];
  for (let i = 0; i < 4; i++) {
    const { seconds, close } = await app.launch("speed");
    starts.push(seconds * 1000);
    await close();
  }
  note("Start until the window can be used", START, starts);

  const { page, close } = await app.launch("speed");
  await prepare(page);
  await measureViews(page);
  await measureEdits(page);
  await measureDrag(page);
  await page.screenshot({ path: "shots/real-app-10000.png" });
  await close();
} finally {
  await app.cleanUp();
}

report();

function report() {
  let slow = false;
  console.log("\n10,000 tasks, release build".padEnd(47), "middle".padStart(9), "slowest".padStart(9), "limit".padStart(9));
  for (const { name, limit, times } of results) {
    const over = limit !== null && middle(times) > limit;
    slow ||= over;
    const cells = [middle(times), Math.max(...times), limit].map((ms) => (ms === null ? "" : `${Math.round(ms)} ms`).padStart(9));
    console.log(name.padEnd(46), ...cells, over ? " TOO SLOW" : "");
  }
  process.exitCode = slow ? 1 : 0;
}

/** Puts a stopwatch in the page: from an input until what it caused is painted. */
function prepare(page) {
  return page.evaluate(() => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    window.until = async (done) => {
      const started = performance.now();
      while (!done()) {
        if (performance.now() - started > 5000) throw new Error(`It never showed up: ${done}`);
        await frame();
      }
    };
    window.timed = async (act, done) => {
      // Let what came before finish, so it is not counted.
      await new Promise((resolve) => setTimeout(resolve, 150));
      const started = performance.now();
      act();
      await window.until(done);
      // The next frame starts when this one is painted.
      await frame();
      return performance.now() - started;
    };
    window.press = (code, key) =>
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { code, key, bubbles: true, cancelable: true }));
    window.go = (name) => [...document.querySelectorAll("nav button")].find((button) => button.textContent.startsWith(name)).click();
    window.title = () => document.querySelector("h1")?.textContent;
    window.option = (name) => [...document.querySelectorAll("[cmdk-item]")].find((item) => item.textContent.startsWith(name));
    window.count = (column) => document.querySelectorAll("[data-column] h2")[column].textContent;
    window.frame = frame;
  });
}

/** Shows a place in one of its views, and waits for it. */
function show(page, place, code) {
  return page.evaluate(
    async ([place, code, shown]) => {
      window.go(place);
      await window.until(() => window.title() === place);
      window.press(code, code.at(-1));
      await window.until(() => document.querySelector(shown));
    },
    [place, code, shown[code]],
  );
}

async function measureViews(page) {
  const views = [
    ["Backlog", "Digit3", "Open a list of 2,500 tasks"],
    ["Backlog", "Digit2", "Open its board"],
    ["Backlog", "Digit1", "Open its overview"],
    ["Work", "Digit3", "Open the largest space as a list"],
    ["Work", "Digit2", "Open the largest space as a board"],
  ];
  for (const [place, code, name] of views) {
    await show(page, place, code);
    note(name, OPEN, await times(6, () => page.evaluate(
      async ([place, shown]) => {
        window.go("Trash");
        await window.until(() => window.title() === "Trash");
        return window.timed(() => window.go(place), () => window.title() === place && document.querySelector(shown));
      },
      [place, shown[code]],
    )));
  }
  note("Open Today", OPEN, await times(6, () => page.evaluate(async () => {
    window.go("Trash");
    await window.until(() => window.title() === "Trash");
    return window.timed(() => window.go("Today"), () => document.querySelector("[role=row][data-task]"));
  })));
}

async function measureEdits(page) {
  await show(page, "Backlog", "Digit3");
  note("Go to the next task with J", EDIT, await times(8, () => page.evaluate(() => {
    const before = document.activeElement;
    return window.timed(() => window.press("KeyJ", "j"), () => document.activeElement !== before && document.activeElement.matches("[data-task]"));
  })));
  note("Change a priority", EDIT, await times(8, (i) => page.evaluate(async (name) => {
    const id = document.activeElement.dataset.task;
    window.press("KeyP", "p");
    await window.until(() => window.option(name));
    const row = () => document.querySelector(`[data-task="${id}"] [aria-label^="${name}"], [data-task="${id}"] [title^="${name}"]`);
    const time = await window.timed(() => window.option(name).click(), row);
    await window.until(() => document.activeElement.matches("[data-task]"));
    return time;
  }, i % 2 ? "Urgent" : "Low")));
  note("Type a letter in Find", EDIT, await times(4, () => page.evaluate(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyK", key: "k", ctrlKey: true, bubbles: true }));
    await window.until(() => document.querySelector("[cmdk-input]"));
    const input = document.querySelector("[cmdk-input]");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    const time = await window.timed(() => {
      set.call(input, "e");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, () => [...document.querySelectorAll("[cmdk-group-heading]")].some((heading) => heading.textContent === "Tasks"));
    document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyK", key: "k", ctrlKey: true, bubbles: true }));
    await window.until(() => !document.querySelector("[cmdk-input]"));
    return time;
  })));

  // Two letters are not in the index, so every text is read. That is the slowest search there is.
  for (const typed of ["th", "keyboard", "น้ำ"]) {
    note(`Search every text for "${typed}"`, null, await times(6, () => page.evaluate(async (text) => {
      const started = performance.now();
      await window.__TAURI_INTERNALS__.invoke("search", { text });
      return performance.now() - started;
    }, typed)));
  }

  await show(page, "Backlog", "Digit2");
  note("Change a status on the board", EDIT, await times(6, () => page.evaluate(async () => {
    const card = document.querySelectorAll("[data-column]")[0].querySelector("[data-task]");
    card.focus();
    await window.until(() => card.matches("[data-current]"));
    window.press("KeyS", "s");
    await window.until(() => window.option("Done"));
    const before = window.count(0);
    const time = await window.timed(() => window.option("Done").click(), () => window.count(0) !== before);
    await window.until(() => !document.querySelector("[role=dialog]"));
    return time;
  })));
  note("Undo", EDIT, await times(6, () => page.evaluate(() => {
    const before = window.count(0);
    return window.timed(
      () => document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyZ", key: "z", ctrlKey: true, bubbles: true })),
      () => window.count(0) !== before,
    );
  })));
}

/** With the real mouse. The clock starts when the button is let go. */
async function measureDrag(page) {
  const drops = [];
  const frames = [];
  for (let i = 0; i < 6; i++) {
    const card = await page.locator("[data-column]").nth(0).locator("[data-task]").nth(1).boundingBox();
    const goal = await page.locator("[data-column]").nth(1).locator("[data-task]").nth(i % 3).boundingBox();
    await page.evaluate(() => {
      const before = window.count(0);
      window.frames = [];
      window.dropped = new Promise((resolve) => {
        let last = performance.now();
        let going = true;
        const tick = async () => {
          while (going) {
            await window.frame();
            window.frames.push(performance.now() - last);
            last = performance.now();
          }
        };
        void tick();
        addEventListener("pointerup", async () => {
          going = false;
          const started = performance.now();
          await window.until(() => window.count(0) !== before);
          await window.frame();
          resolve(performance.now() - started);
        }, { once: true, capture: true });
      });
    });
    await page.mouse.move(card.x + 80, card.y + 12);
    await page.mouse.down();
    await page.mouse.move(card.x + 95, card.y + 24, { steps: 3 });
    await page.mouse.move(goal.x + 80, goal.y + 8, { steps: 25 });
    await page.mouse.up();
    drops.push(await page.evaluate(() => window.dropped));
    frames.push(...(await page.evaluate(() => window.frames)));
    await page.waitForTimeout(100);
  }
  note("Drop a card in another column", EDIT, drops);
  note("One frame while dragging", null, frames);
}

async function times(count, once) {
  const all = [];
  for (let i = 0; i < count; i++) all.push(await once(i));
  return all;
}
