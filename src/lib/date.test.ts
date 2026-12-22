import { expect, it } from "vitest";
import { formatDay, formatLongDay } from "./date";

it("writes days the way the mockups do", () => {
  expect(formatLongDay(new Date(2026, 11, 22))).toBe("Tuesday 22 December");
  expect(formatDay(new Date(2026, 11, 5), new Date(2026, 0, 1))).toBe("5 Dec");
  expect(formatDay(new Date(2025, 11, 5), new Date(2026, 0, 1))).toBe("5 Dec 2025");
});
