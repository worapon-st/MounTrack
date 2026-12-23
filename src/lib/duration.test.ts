import { describe, expect, it } from "vitest";
import { formatDuration, parseDuration } from "./duration";

describe("durations", () => {
  it.each([
    ["90", 90],
    ["45m", 45],
    ["1h 30m", 90],
    ["1h30", 90],
    ["1.5h", 90],
    ["1,5 hours", 90],
    ["2d", 960],
    ["0", null],
    ["", null],
    ["soon", null],
  ])("reads %s as %s minutes", (text, minutes) => expect(parseDuration(text)).toBe(minutes));

  it("writes them short", () => {
    expect([45, 240, 90, 0].map(formatDuration)).toEqual(["45m", "4h", "1h 30m", "0m"]);
  });
});
