import { expect, test } from "vitest";
import { keyCaps, readKeys } from "./capture-key";

const press = (code: string, held: Partial<Record<"ctrlKey" | "altKey" | "shiftKey" | "metaKey", boolean>> = {}) =>
  readKeys({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...held });

test("keys are read by where they are, not by what they type", () => {
  expect(press("KeyN", { ctrlKey: true, altKey: true })).toEqual({ key: "Ctrl+Alt+KeyN", done: true });
  expect(press("AltLeft", { ctrlKey: true, altKey: true })).toEqual({ key: "Ctrl+Alt", done: false });
  expect(press("F9", { metaKey: true, shiftKey: true })).toEqual({ key: "Shift+Super+F9", done: true });
});

test("and shown as the key caps say", () => {
  expect(keyCaps("Ctrl+Alt+KeyN")).toEqual(["Ctrl", "Alt", "N"]);
  expect(keyCaps("Shift+Super+Digit1")).toEqual(["Shift", "Win", "1"]);
  expect(keyCaps("")).toEqual([]);
});
