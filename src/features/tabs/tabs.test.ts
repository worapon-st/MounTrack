import { describe, expect, it } from "vitest";
import type { OpenTabs, TabTarget } from "@/api";
import { activeTarget, closeTab, closeWhere, openTab, replaceTab, stepTab, withDefault } from "./tabs";

const kinds = (open: OpenTabs) => open.tabs.map((tab) => tab.kind).join(" ");
const of = (active: number, ...names: ("today" | "docs" | "graph" | "chat")[]): OpenTabs => ({
  tabs: names.map((kind): TabTarget => ({ kind })),
  active,
});

describe("tabs", () => {
  it("starts on Today", () => {
    expect(withDefault({ tabs: [], active: 0 })).toEqual(of(0, "today"));
  });

  it("opens an item once and returns to it after that", () => {
    const space = { kind: "space", id: "a" } as const;
    const opened = openTab(of(0, "today"), space);
    expect(opened).toEqual({ tabs: [{ kind: "today" }, space], active: 1 });
    expect(openTab({ ...opened, active: 0 }, space)).toEqual(opened);
  });

  it("treats two spaces as two tabs", () => {
    const one = openTab(of(0, "today"), { kind: "space", id: "a" });
    expect(openTab(one, { kind: "space", id: "b" }).tabs).toHaveLength(3);
  });

  it.each([
    ["a tab before the active one", 0, 2, "graph"],
    ["the active tab", 1, 1, "graph"],
    ["the active tab at the end", 2, 2, "docs"],
    ["a tab after the active one", 2, 0, "today"],
  ])("closing %s keeps a sensible tab active", (_, closed, active, expected) => {
    expect(activeTarget(closeTab(of(active, "today", "docs", "graph"), closed)).kind).toBe(expected);
  });

  it("closing the last tab leaves Today", () => {
    expect(kinds(closeTab(of(0, "docs"), 0))).toBe("today");
  });

  it("stepping wraps around both ends", () => {
    expect(stepTab(of(2, "today", "docs", "graph"), 1).active).toBe(0);
    expect(stepTab(of(0, "today", "docs", "graph"), -1).active).toBe(2);
  });

  it("the arrows on a task keep its tab, unless the next one is open already", () => {
    const [a, b] = [{ kind: "task", id: "a" }, { kind: "task", id: "b" }] as const;
    const open: OpenTabs = { tabs: [{ kind: "today" }, a], active: 1 };
    expect(replaceTab(open, b)).toEqual({ tabs: [{ kind: "today" }, b], active: 1 });
    expect(replaceTab({ ...open, tabs: [b, a] }, b)).toEqual({ tabs: [b, a], active: 0 });
  });

  it("closes every tab of something that was deleted", () => {
    const open = of(1, "today", "docs", "graph", "docs");
    expect(closeWhere(open, (tab) => tab.kind === "docs")).toEqual(of(1, "today", "graph"));
  });
});
