import { describe, expect, it } from "vitest";
import { parseNumber } from "./number";

describe("typed numbers", () => {
  it.each([
    ["12", 12],
    ["-1.5", -1.5],
    ["1,5", 1.5],
    ["1,250", 1250],
    ["1,250.50", 1250.5],
    ["1.250,5", 1250.5],
    ["1 250,5", 1250.5],
    ["1.000.000", 1_000_000],
    ["1.250", 1.25],
    [".5", 0.5],
    ["1.2.3", null],
    ["1,2,3", null],
    ["12 euro", null],
    ["", null],
  ])("reads %s as %s", (text, value) => expect(parseNumber(text)).toBe(value));
});
