import { describe, expect, it } from "vitest";
import type { Task } from "@/api";
import { byDay, firstOf, fitting, putOn, weeksOf } from "./days";

const task = (id: string, dates: Partial<Task> = {}) => ({ id, startDate: null, dueDate: null, dueTime: null, ...dates }) as Task;
const ids = (tasks: Task[] | undefined) => tasks?.map(({ id }) => id);

describe("weeksOf", () => {
  it("shows a month with the weeks it needs, Monday first", () => {
    const december = weeksOf("month", "2026-12-23");
    expect([december.length, december[0]?.[0], december.at(-1)?.[6]]).toEqual([5, "2026-11-30", "2027-01-03"]);
    expect(weeksOf("month", "2027-02-14")).toHaveLength(4);
    expect(weeksOf("month", "2026-08-01")).toHaveLength(6);
  });
  it("shows the week around a day", () => {
    expect(weeksOf("week", "2027-01-03")).toEqual([
      ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"],
    ]);
  });
});

it("puts a task on its due date, or else on its start, with the times in order", () => {
  const tasks = [
    task("late", { dueDate: "2026-12-23", dueTime: "17:00" }),
    task("early", { dueDate: "2026-12-23", dueTime: "09:00" }),
    task("all day", { dueDate: "2026-12-23", startDate: "2026-12-20" }),
    task("start", { startDate: "2026-12-20" }),
    task("none"),
    task("closed"),
  ];
  const isClosed = ({ id }: Task) => id === "closed";
  const { on, without } = byDay(tasks, false, isClosed);
  expect(ids(on.get("2026-12-23"))).toEqual(["all day", "early", "late"]);
  expect(ids(on.get("2026-12-20"))).toEqual(["start"]);
  expect(ids(without)).toEqual(["none"]);
  expect(ids(byDay(tasks, true, isClosed).on.get("2026-12-23"))).toEqual(["late", "early", "all day"]);
});

it("moves tasks together, and only when that changes something", () => {
  const held = task("a", { dueDate: "2026-12-30" });
  expect(putOn(held, ["a", "b"], "2027-01-02")).toMatchObject({ ids: ["a", "b"], edits: [{ set: "shift", to: 3 }] });
  expect(putOn(held, ["a"], "2026-12-30")).toBeNull();
  expect(putOn(task("n"), ["n"], "2026-12-30")).toMatchObject({ edits: [{ set: "due", to: "2026-12-30" }] });
  expect(putOn(task("n"), ["n"], null)).toBeNull();
  expect(putOn(held, ["a"], null)).toMatchObject({
    edits: [
      { set: "start", to: null },
      { set: "due", to: null },
    ],
  });
});

it("keeps a line to say how many more there are, and what was just moved in sight", () => {
  expect([fitting(3, 3), fitting(4, 3), fitting(2, 0)]).toEqual([3, 2, 0]);
  const all = ["a", "b", "c", "d"].map((id) => task(id));
  expect(ids(firstOf(all, 2, "d"))).toEqual(["a", "d"]);
  expect(ids(firstOf(all, 2, "b"))).toEqual(["a", "b"]);
});
