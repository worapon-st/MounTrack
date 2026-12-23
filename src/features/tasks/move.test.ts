import { describe, expect, it } from "vitest";
import type { Task } from "@/api";
import type { Group } from "@/features/views/arrange";
import { moveStep } from "./move";

const group = (id: string, ...tasks: string[]): Group => ({
  id,
  name: id,
  by: "status",
  tasks: tasks.map((task) => ({ id: task }) as Task),
  edits: [{ set: "status", to: id }],
});
const groups = [group("todo", "a", "b", "c", "d"), group("doing", "x"), group("done")];
const after = (ids: string[], to: "up" | "down" | "left" | "right", sorted = false) => {
  const action = moveStep(groups, ids, to, sorted);
  return action?.kind === "editTasks" ? action : null;
};

describe("moving tasks with the keys", () => {
  it.each([
    ["down", ["a"], "b"],
    ["up", ["c"], "a"],
    ["up", ["b"], null],
    ["down", ["a", "b"], "c"],
    ["up", ["c", "d"], "a"],
  ] as const)("%s puts %j after %s", (to, ids, place) => {
    expect(after([...ids], to)).toEqual({ kind: "editTasks", ids, edits: [{ set: "after", to: place }] });
  });

  it("stops at the ends", () => {
    expect([after(["a"], "up"), after(["d"], "down"), after(["a"], "left")]).toEqual([null, null, null]);
  });

  it("goes to the next column at the same height, or at its end", () => {
    expect(after(["a"], "right")?.edits).toEqual([{ set: "status", to: "doing" }, { set: "after", to: null }]);
    expect(after(["d"], "right")?.edits).toEqual([{ set: "status", to: "doing" }, { set: "after", to: "x" }]);
  });

  it("in a sorted view only the column can change", () => {
    expect(after(["a"], "down", true)).toBeNull();
    expect(after(["a"], "right", true)?.edits).toEqual([{ set: "status", to: "doing" }]);
  });
});
