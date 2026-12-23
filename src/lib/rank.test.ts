import { expect, it } from "vitest";
import { best, ranker } from "./rank";

it("puts a title that starts with the text before one that only contains it", () => {
  const ho = ranker("ho");
  expect(ho("Home")).toBeGreaterThan(ho("Go home"));
  expect(ho("Go home")).toBeGreaterThan(ho("Workshop"));
  expect(ranker("home")("Home")).toBeGreaterThan(ranker("home")("Home office"));
});

it("needs every word, in any order", () => {
  expect(ranker("theme light")("Use the light theme")).toBeGreaterThan(0);
  expect(ranker("theme dark")("Use the light theme")).toBe(0);
});

it("finds a Thai word inside a longer one", () => {
  expect(ranker("สำรอง")("เขียนคู่มือการสำรองข้อมูล")).toBeGreaterThan(0);
});

it("keeps the best few, and equal ones in their order", () => {
  const titles = ["Paint the shed", "A shed plan", "Shed", "The other shed", "Garden"];
  expect(best(titles, ranker("shed"), 3).map((found) => found.item)).toEqual(["Shed", "Paint the shed", "A shed plan"]);
});
