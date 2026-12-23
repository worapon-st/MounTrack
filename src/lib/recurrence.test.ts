import { describe, expect, it } from "vitest";
import type { RepeatRule } from "@/api";
import cases from "./recurrence.cases.json";
import { describeRule, firstDay, nextDay } from "./recurrence";

describe("nextDay", () => {
  it.each(cases)("$name", ({ rule, from, after, next }) => {
    expect(nextDay(rule as RepeatRule, from, after)).toBe(next);
  });

  it("can start today", () => {
    expect(firstDay({ every: "day", interval: 2 }, "2026-12-23")).toBe("2026-12-23");
    expect(firstDay({ every: "week", interval: 1, days: [2] }, "2026-12-23")).toBe("2026-12-23");
    expect(firstDay({ every: "month", interval: 1, day: 31 }, "2027-02-10")).toBe("2027-02-28");
  });
});

describe("describeRule", () => {
  it("reads as a sentence", () => {
    expect(describeRule({ every: "day", interval: 1 })).toBe("Every day");
    expect(describeRule({ every: "week", interval: 1, days: [0, 1, 2, 3, 4] })).toBe("Every weekday");
    expect(describeRule({ every: "week", interval: 2, days: [0, 2, 4] })).toBe("Every 2 weeks on Mon, Wed and Fri");
    expect(describeRule({ every: "month", interval: 3, day: 31 })).toBe("Every 3 months on day 31");
    expect(describeRule({ every: "year", interval: 1, month: 2, day: 29 })).toBe("Every year on 29 February");
  });
});
