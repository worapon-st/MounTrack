import { expect, it } from "vitest";
import { daysBetween, formatDay, formatLongDay, formatMoment } from "./date";

it("writes days the way the mockups do", () => {
  expect(formatLongDay(new Date(2026, 11, 22))).toBe("Tuesday 22 December");
  expect(formatDay(new Date(2026, 11, 5), new Date(2026, 0, 1))).toBe("5 Dec");
  expect(formatDay(new Date(2025, 11, 5), new Date(2026, 0, 1))).toBe("5 Dec 2025");
});

it("says today and yesterday by the calendar, not by 24 hours", () => {
  const now = new Date(2026, 11, 23, 0, 30);
  expect(formatMoment(new Date(2026, 11, 23, 0, 5).toISOString(), now)).toBe("Today 00:05");
  expect(formatMoment(new Date(2026, 11, 22, 23, 50).toISOString(), now)).toBe("Yesterday 23:50");
  expect(formatMoment(new Date(2026, 11, 5, 8, 0).toISOString(), now)).toBe("5 Dec 08:00");
  expect(daysBetween(new Date(2026, 2, 28), new Date(2026, 2, 30))).toBe(2);
});
