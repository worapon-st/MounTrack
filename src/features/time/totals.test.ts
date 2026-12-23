import { describe, expect, it } from "vitest";
import type { TimeEntry } from "@/api";
import { formatClock, formatSpent, secondsOf, stretches, sumBy, total } from "./totals";

const local = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();
const entry = (taskId: string, startedAt: string, endedAt: string | null): TimeEntry => ({
  id: `${taskId}${startedAt}`,
  taskId,
  startedAt,
  endedAt,
});

describe("stretches", () => {
  it("cuts work past midnight on my own clock", () => {
    const all = stretches([entry("a", local(21, 23), local(23, 1, 30))]);
    expect(all).toEqual([
      { taskId: "a", day: "2026-12-21", seconds: 3600 },
      { taskId: "a", day: "2026-12-22", seconds: 86_400 },
      { taskId: "a", day: "2026-12-23", seconds: 5400 },
    ]);
  });

  it("counts the timer up to now, and nothing when the clock was set back", () => {
    const timer = entry("a", local(22, 10), null);
    const at = (iso: string) => new Date(iso).getTime();
    expect(total(stretches([timer], at(local(22, 10, 42))))).toBe(42 * 60);
    expect(stretches([timer], at(local(22, 9)))).toEqual([]);
    expect(secondsOf(timer, at(local(22, 9)))).toBe(0);
  });

  it("adds up by day and by task", () => {
    const all = stretches([
      entry("a", local(21, 9), local(21, 10)),
      entry("b", local(21, 10), local(21, 12)),
      entry("a", local(22, 9), local(22, 10)),
    ]);
    expect(sumBy(all, (stretch) => stretch.day)).toEqual(
      new Map([
        ["2026-12-21", 3 * 3600],
        ["2026-12-22", 3600],
      ]),
    );
    expect(sumBy(all, (stretch) => stretch.taskId)).toEqual(
      new Map([
        ["a", 2 * 3600],
        ["b", 2 * 3600],
      ]),
    );
  });
});

it("writes how long", () => {
  expect([0, 1, 59, 90, 3600, 7920].map(formatSpent)).toEqual(["0m", "1m", "1m", "2m", "1h", "2h 12m"]);
  expect([0, 5.9, 2538, 3725].map(formatClock)).toEqual(["0:00", "0:05", "42:18", "1:02:05"]);
});
