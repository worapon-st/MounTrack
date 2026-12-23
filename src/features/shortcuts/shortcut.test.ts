// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { isComposing, isTyping, keyLabels, matches } from "./shortcut";

const press = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);
const find = { code: "KeyK", label: "K", mod: true };
const help = { code: "Slash", label: "?", shift: true };

describe("shortcuts", () => {
  it("follows the physical key on a Thai layout", () => {
    expect(matches(press({ code: "KeyK", key: "า", ctrlKey: true }), find)).toBe(true);
    expect(matches(press({ code: "Slash", key: "ฦ", shiftKey: true }), help)).toBe(true);
  });

  it("shows the keys the way people say them", () => {
    expect(keyLabels(find)).toEqual(["Ctrl", "K"]);
    expect(keyLabels(help)).toEqual(["?"]);
    expect(keyLabels({ code: "Tab", label: "Tab", mod: true, shift: true })).toEqual(["Ctrl", "Shift", "Tab"]);
  });

  it("needs exactly the named modifiers", () => {
    expect(matches(press({ code: "KeyK" }), find)).toBe(false);
    expect(matches(press({ code: "KeyK", ctrlKey: true, shiftKey: true }), find)).toBe(false);
    expect(matches(press({ code: "KeyK", ctrlKey: true, altKey: true }), find)).toBe(false);
  });

  it("knows when a word is being composed", () => {
    expect(isComposing(press({ code: "KeyK", isComposing: true }))).toBe(true);
    expect(isComposing(press({ code: "KeyK", keyCode: 229 }))).toBe(true);
    expect(isComposing(press({ code: "KeyK", keyCode: 75 }))).toBe(false);
  });

  it("knows a text field from a checkbox", () => {
    const text = document.createElement("input");
    const box = Object.assign(document.createElement("input"), { type: "checkbox" });
    expect([isTyping(text), isTyping(box), isTyping(document.body), isTyping(null)]).toEqual([true, false, false, false]);
  });
});
