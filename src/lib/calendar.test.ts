import { describe, expect, it } from "vitest";
import { addDays, addMonths, formatDue, formatFullDay, monthGrid, parseDay, parseTime, todayKey } from "./calendar";

/** A Wednesday. */
const today = "2026-12-23";

it("takes today from the local clock, also just after midnight", () => {
  expect(todayKey(new Date(2026, 11, 23, 0, 1))).toBe("2026-12-23");
  expect(todayKey(new Date(2026, 11, 23, 23, 59))).toBe("2026-12-23");
});

it("counts days across months, years, leap days and clock changes", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
});

it("keeps to the end of a shorter month", () => {
  expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
  expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  expect(addMonths("2026-12-31", 12)).toBe("2027-12-31");
});

it("shows six weeks from Monday that hold the whole month", () => {
  const grid = monthGrid("2026-12-23");
  expect(grid.map((week) => week.length)).toEqual([7, 7, 7, 7, 7, 7]);
  expect([grid[0]?.[0], grid[0]?.[1], grid[5]?.[6]]).toEqual(["2026-11-30", "2026-12-01", "2027-01-10"]);
  expect(monthGrid("2027-02-10")[0]?.[0]).toBe("2027-02-01");
});

describe("reading a typed day", () => {
  it.each([
    ["today", "2026-12-23"],
    [" Tomorrow ", "2026-12-24"],
    ["yesterday", "2026-12-22"],
    ["fri", "2026-12-25"],
    ["Monday", "2026-12-28"],
    ["wed", "2026-12-30"],
    ["thurs", "2026-12-24"],
    ["+3", "2026-12-26"],
    ["25 dec", "2026-12-25"],
    ["25dec", "2026-12-25"],
    ["25  December", "2026-12-25"],
    ["23 dec", "2026-12-23"],
    ["5 jan", "2027-01-05"],
    ["25 dec 2027", "2027-12-25"],
    ["2026-12-25", "2026-12-25"],
    ["25/12", "2026-12-25"],
    ["1/2", "2027-02-01"],
    ["1/2/2028", "2028-02-01"],
    ["29 feb", "2028-02-29"],
  ])("%s is %s", (text, day) => expect(parseDay(text, today)).toBe(day));

  it.each(["", "31 feb", "2026-02-30", "25/13", "0 dec", "25 xyz", "de", "soon", "constructor", "+", "12"])("%j is not a day", (text) =>
    expect(parseDay(text, today)).toBeNull(),
  );
});

it("reads a time on the 24 hour clock", () => {
  expect(["9", "930", "9:30", "0930", "17.30", "00:00"].map(parseTime)).toEqual(["09:00", "09:30", "09:30", "09:30", "17:30", "00:00"]);
  expect(["", "24", "9:60", "9:3", "noon"].map(parseTime)).toEqual([null, null, null, null, null]);
});

it("names near days and writes the rest like the mockups", () => {
  expect(["2026-12-22", today, "2026-12-24"].map((key) => formatDue(key, today))).toEqual(["Yesterday", "Today", "Tomorrow"]);
  expect(formatDue("2026-12-25", today)).toBe("Fri 25 Dec");
  expect(["2027-01-03", "2027-08-03"].map((key) => formatDue(key, today))).toEqual(["Sun 3 Jan", "Tue 3 Aug 2027"]);
  expect(formatDue("2027-01-01", "2026-12-31")).toBe("Tomorrow");
  expect(formatFullDay("2026-12-25")).toBe("Friday 25 December 2026");
});
