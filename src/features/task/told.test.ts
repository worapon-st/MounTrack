import { describe, expect, test } from "vitest";
import type { Happened, TimelineEntry } from "@/api";
import { shown, told } from "./told";

const today = "2026-12-23";
const say = (what: Exclude<Happened, { kind: "comment" }>) => told(what, today).text;

describe("told", () => {
  test.each<[Exclude<Happened, { kind: "comment" }>, string]>([
    [{ kind: "status", from: "Active", to: "Done", category: "done" }, "Status: Active to Done"],
    [{ kind: "status", from: null, to: "Done", category: "done" }, "Status: a deleted status to Done"],
    [{ kind: "priority", from: "none", to: "high" }, "Priority: High"],
    [{ kind: "priority", from: "high", to: "none" }, "Priority: High to none"],
    [{ kind: "due", from: "2026-12-23", to: "2026-12-24" }, "Due date: Wed 23 Dec to Thu 24 Dec"],
    [{ kind: "due", from: "2026-12-24", to: null }, "Due date: Thu 24 Dec to none"],
    [{ kind: "estimate", from: null, to: 90 }, "Estimate: 1h 30m"],
    [{ kind: "repeat", to: { every: "week", interval: 1, days: [0, 3] } }, "Repeat: every week on Mon and Thu"],
    [{ kind: "tag", name: "ux", added: true }, "Added the tag #ux"],
    [{ kind: "blocker", title: null, added: false }, "No longer waits for a deleted task"],
    [{ kind: "field", name: "Effort", from: ["Small"], to: ["Large", "Medium"] }, "Effort: Small to Large, Medium"],
    [{ kind: "field", name: "Day", from: null, to: "2026-12-24" }, "Day: Thu 24 Dec"],
    [{ kind: "field", name: "Checked", from: null, to: true }, "Checked: Yes"],
    [{ kind: "subtask", title: "Part", action: "update", done: true }, "Finished the subtask “Part”"],
    [{ kind: "checklistItem", text: "Step", action: "create", done: false }, "Added “Step” to the checklist"],
    [{ kind: "checklistItem", text: "Step", action: "delete", done: false }, "Deleted “Step” from the checklist"],
    [{ kind: "timerStopped", seconds: 2520 }, "Stopped the timer after 42m"],
    [{ kind: "time", action: "update", seconds: 3600 }, "Changed tracked time to 1h"],
  ])("%o", (what, text) => {
    expect(say(what)).toBe(text);
  });
});

describe("shown", () => {
  const entries = (...kinds: string[]): TimelineEntry[] =>
    kinds.map((kind, i) => ({ id: String(i), at: "", byAi: false, what: kind === "comment" ? { kind, body: "", edited: false } : ({ kind } as Happened) }));
  const ids = (all: TimelineEntry[], most: number) => shown(all, most).entries.map(({ id }) => id).join("");

  test("leaves out the oldest changes and never a comment", () => {
    const all = entries("timerStarted", "comment", "timerStarted", "timerStarted", "comment");
    expect(ids(all, 1)).toBe("134");
    expect(shown(all, 1).left).toBe(2);
    expect(ids(all, 3)).toBe("01234");
  });

  test("tells of a stretch of writing once, at its end", () => {
    expect(ids(entries("description", "description", "comment", "description"), 9)).toBe("123");
  });
});
