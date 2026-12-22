import { expect, it } from "vitest";
import { rank } from "./rank";

it("puts a title that starts with the text before one that only contains it", () => {
  expect(rank("Home", "ho")).toBeGreaterThan(rank("Go home", "ho"));
  expect(rank("Go home", "ho")).toBeGreaterThan(rank("Workshop", "ho"));
});

it("needs every word, in any order", () => {
  expect(rank("Use the light theme", "theme light")).toBeGreaterThan(0);
  expect(rank("Use the light theme", "theme dark")).toBe(0);
});

it("finds a Thai word inside a longer one", () => {
  expect(rank("เขียนคู่มือการสำรองข้อมูล", "สำรอง")).toBeGreaterThan(0);
});
