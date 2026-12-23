import { describe, expect, it } from "vitest";
import type { Task } from "@/api";
import { createFakeApi } from "@/api/fake";
import { buildWorkspace, type Scope } from "@/features/data/workspace";
import { addDays, todayKey } from "@/lib/calendar";
import { at, breakdown, daysOf, pathOf, progressNow, untilToday } from "./progress";

const today = todayKey();
const day = (offset: number) => addDays(today, offset);

async function demo(change: (task: Task) => Task = (task) => task) {
  const { load } = createFakeApi("demo");
  const [structure, tasks] = [await load.structure(), await load.tasks()];
  const scope: Scope = { kind: "list", id: structure.lists.find(({ name }) => name === "ProjTracker")?.id ?? "" };
  return { workspace: buildWorkspace(structure, tasks.map(change)), scope, history: await load.progress({ kind: "list", id: scope.id }) };
}

describe("how far a project is", () => {
  it("counts tasks and follows the due dates", async () => {
    const { workspace, scope } = await demo();
    const now = progressNow(workspace, scope, today);
    expect([now.scope, now.started, now.completed, now.undated]).toEqual([8, 5, 2, 0]);
    // Two are late and one is due today, so tomorrow all three can be done.
    expect(now.forecast).toEqual([
      { day: day(1), value: 5 },
      { day: day(3), value: 6 },
      { day: day(6), value: 7 },
      { day: day(9), value: 8 },
    ]);
    expect(now.ends).toBe(day(9));
  });

  it("leaves out what has no due date, and says how much that is", async () => {
    const { workspace, scope } = await demo((task) => ({ ...task, dueDate: null }));
    const now = progressNow(workspace, scope, today);
    expect([now.forecast, now.ends, now.undated]).toEqual([[], null, 6]);
  });

  it("agrees with the log of the fake", async () => {
    const { history } = await demo();
    expect(history.at(-1)).toEqual({ day: today, scope: 8, started: 5, completed: 2 });
  });
});

describe("the chart", () => {
  it("runs from the first day to the last due date, and never less than a week", () => {
    const history = [{ day: day(-3), scope: 1, started: 0, completed: 0 }];
    expect(daysOf(history, [{ day: day(9), value: 1 }], day(-8), day(12), today)).toEqual({ from: day(-8), to: day(12) });
    expect(daysOf([], [], null, null, today)).toEqual({ from: day(-6), to: today });
  });

  it("starts with nothing and ends with what the app shows now", () => {
    const past = [
      { day: day(-2), scope: 1, started: 0, completed: 0 },
      { day: today, scope: 1, started: 1, completed: 0 },
    ];
    const line = untilToday(past, { scope: 2, started: 1, completed: 1 }, day(-6), today);
    expect(line.map(({ day, scope, completed }) => [day, scope, completed])).toEqual([
      [day(-6), 0, 0],
      [day(-2), 1, 0],
      [today, 2, 1],
    ]);
    expect(at(line, day(-1))?.scope).toBe(1);
    expect(at(line, day(-9))).toBeUndefined();
  });

  it("stays level until the day before a change", () => {
    const points = [
      { day: "2026-12-01", value: 0 },
      { day: "2026-12-05", value: 2 },
      { day: "2026-12-06", value: 4 },
    ];
    expect(pathOf(points, "2026-12-01", "2026-12-11", 4)).toBe("M0 100L30 100L40 50L50 0");
    expect(pathOf([], "2026-12-01", "2026-12-11", 4)).toBe("");
  });
});

it("divides the tasks by tag, priority or list, without empty parts", async () => {
  const { workspace, scope } = await demo();
  const { tasks } = progressNow(workspace, scope, today);
  const parts = (by: Parameters<typeof breakdown>[3]) =>
    breakdown(workspace, scope, tasks, by).map(({ name, done, total }) => `${name} ${done} of ${total}`);
  expect(parts("tag")).toEqual(["database 0 of 1", "ux 0 of 2", "docs 0 of 1", "No tag 2 of 4"]);
  expect(parts("priority")).toEqual(["Urgent 0 of 1", "High 1 of 3", "Normal 1 of 3", "Low 0 of 1"]);
  expect(parts("list")).toEqual(["ProjTracker 2 of 8"]);
});
