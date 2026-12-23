import { describe, expect, it } from "vitest";
import type { Task } from "@/api";
import { staysPut } from "./drop-target";

const tasks = ["a", "b", "c", "d"].map((id) => ({ id }) as Task);

describe("dropping a card where it was", () => {
  it.each([
    [["b"], "a", true],
    [["a"], null, true],
    [["b", "c"], "a", true],
    [["b"], "c", false],
    [["b"], null, false],
    // Two cards that were apart come together.
    [["a", "c"], null, false],
    [["b", "x"], "a", false],
  ])("%j after %s changes nothing: %s", (ids, after, same) => {
    expect(staysPut(tasks, ids, after, false)).toBe(same);
  });

  it("in a sorted column no place inside it is a change", () => {
    expect(staysPut(tasks, ["b"], "d", true)).toBe(true);
    expect(staysPut(tasks, ["x"], "d", true)).toBe(false);
  });
});
