import { describe, expect, it } from "vitest";
import type { Task } from "@/api";
import { dragged, inOrder, lineBetween, marks, rangeOf, resize, setStretch, stretchOf } from "./days";

const task = (id: string, startDate: string | null, dueDate: string | null) => ({ id, startDate, dueDate }) as Task;
const edits = (action: ReturnType<typeof resize>) => (action?.kind === "editTasks" ? action.edits : null);

describe("a bar", () => {
  it("runs from the start to the due date, or is the one day there is", () => {
    expect(stretchOf(task("a", "2026-12-20", "2026-12-22"))).toEqual({ from: "2026-12-20", to: "2026-12-22" });
    expect(stretchOf(task("a", null, "2026-12-22"))).toEqual({ from: "2026-12-22", to: "2026-12-22" });
    expect(stretchOf(task("a", "2026-12-20", null))).toEqual({ from: "2026-12-20", to: "2026-12-20" });
    expect(stretchOf(task("a", null, null))).toBeNull();
  });

  it("moves as a whole and never gets shorter than a day", () => {
    const bar = { from: "2026-12-30", to: "2027-01-02" };
    expect(dragged(bar, "move", 2)).toEqual({ from: "2027-01-01", to: "2027-01-04" });
    expect(dragged(bar, "from", 9)).toEqual({ from: "2027-01-02", to: "2027-01-02" });
    expect(dragged(bar, "to", -9)).toEqual({ from: "2026-12-30", to: "2026-12-30" });
  });

  it("changes only the date that was dragged", () => {
    const both = task("a", "2026-12-20", "2026-12-22");
    expect(edits(resize(both, "to", 1))).toEqual([{ set: "due", to: "2026-12-23" }]);
    expect(edits(resize(both, "from", 1))).toEqual([{ set: "start", to: "2026-12-21" }]);
    expect(resize(both, "to", 0)).toBeNull();
  });

  it("gets a start when a single day is made longer", () => {
    const due = task("a", null, "2026-12-22");
    expect(edits(resize(due, "from", -2))).toEqual([{ set: "start", to: "2026-12-20" }]);
    expect(edits(resize(due, "to", 1))).toEqual([
      { set: "start", to: "2026-12-22" },
      { set: "due", to: "2026-12-23" },
    ]);
    expect(edits(setStretch(task("a", null, null), { from: "2026-12-22", to: "2026-12-22" }))).toEqual([{ set: "due", to: "2026-12-22" }]);
  });
});

it("puts the earliest first and what is still to be planned last", () => {
  const tasks = [task("none", null, null), task("late", "2026-12-24", null), task("closed", null, null), task("early", null, "2026-12-01")];
  const ids = (sorted: boolean) => inOrder(tasks, sorted, ({ id }) => id === "closed").map(({ id }) => id);
  expect(ids(false)).toEqual(["early", "late", "none"]);
  expect(ids(true)).toEqual(["late", "early", "none"]);
});

it("has room for a year around everything, whatever year was typed", () => {
  const days = (...tasks: Task[]) => Math.round(rangeOf(tasks, "2026-12-23").days / 365.25);
  expect(days()).toBe(3);
  expect(days(task("a", "2024-05-01", "2028-01-01"))).toBe(7);
  expect(days(task("a", "0001-01-01", "9999-12-31"))).toBe(203);
});

describe("the names at the top", () => {
  it("are days, Mondays or months", () => {
    expect(marks("day", "2026-12-31", "2027-01-02").map(({ above, label }) => `${above} ${label}`)).toEqual([
      "Thu 31",
      "Fri 1 Jan",
      "Sat 2",
    ]);
    expect(marks("week", "2026-12-23", "2027-01-04").map(({ label }) => label)).toEqual(["21 Dec", "28 Dec", "4 Jan"]);
    const months = marks("month", "2026-12-23", "2027-02-04");
    expect(months.map(({ label, days }) => [label, days])).toEqual([
      ["December", 31],
      ["January 2027", 31],
      ["February", 28],
    ]);
  });
});

describe("a line", () => {
  const from = { left: 0, right: 100, y: 23 };
  it("goes to the start of a later bar", () => {
    expect(lineBetween(from, { left: 200, right: 300, y: 115 })).toBe("M100 23H113V115H200");
  });
  it("ends on the edge of a bar right below or above", () => {
    expect(lineBetween(from, { left: 100, right: 186, y: 69 })).toBe("M100 23H113V55");
    expect(lineBetween({ ...from, y: 69 }, { left: 100, right: 186, y: 23 })).toBe("M100 69H113V37");
  });
  it("goes back between the rows to an earlier bar", () => {
    expect(lineBetween(from, { left: 20, right: 60, y: 115 })).toBe("M100 23H113V92H7V115H20");
  });
});
