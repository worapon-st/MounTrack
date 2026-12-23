import { Plus } from "lucide-react";
import { describe, expect, it } from "vitest";
import type { SearchHit } from "@/api";
import { scenarioNamed } from "@/api/fake/scenarios";
import { buildWorkspace } from "@/features/data/workspace";
import type { AppCommand } from "@/features/shortcuts/commands";
import { cutAtWords, search } from "./search";

const { structure, tasks } = scenarioNamed("demo").start;
const workspace = buildWorkspace(structure, tasks);
const command = (id: string, title: string, more: Partial<AppCommand> = {}): AppCommand => ({ id, title, group: "Create", icon: Plus, run: () => undefined, ...more });
const commands = [command("doc", "Create doc"), command("off", "Create nothing", { available: () => false }), command("find", "Find")];

const shown = (query: string, hits: SearchHit[] = []) =>
  search(workspace, commands, query, hits)
    .filter(({ entries }) => entries.length > 0)
    .map(({ heading, entries }) => [heading, ...entries.map((entry) => (entry.kind === "command" ? entry.command.title : entry.kind === "note" ? entry.text : entry.title))]);
const hit = (kind: "doc" | "task", title: string, text: string): SearchHit => {
  const found = kind === "doc" ? structure.docs.find((doc) => doc.title === title) : tasks.find((task) => task.title === title);
  return { item: { kind, id: found?.id ?? "" }, title, text };
};

describe("Find", () => {
  it("offers what can be done here when nothing is typed", () => {
    expect(shown("  ")).toEqual([["Create", "Create doc"]]);
  });

  it("puts the kind that fits best first", () => {
    expect(shown("data model")).toEqual([["Docs", "Data model"]]);
    expect(shown("database")).toEqual([["Places", "database"]]);
    expect(shown("doc").map(([heading]) => heading)).toEqual(["Places", "Actions", "Tasks"]);
  });

  it("says where a task and a doc are", () => {
    const places = search(workspace, [], "migrations").flatMap(({ entries }) => entries.map((entry) => (entry.kind === "item" ? entry.place : "")));
    expect(places).toEqual(["Personal / Side projects / ProjTracker"]);
    const [doc] = search(workspace, [], "sensor wiring").flatMap(({ entries }) => entries);
    expect(doc).toMatchObject({ kind: "item", place: "Electronics bench" });
  });

  it("adds what has the words in its text, but nothing twice", () => {
    const hits = [hit("doc", "Journal", "Today I settled the Data model"), hit("doc", "Data model", "a data model"), hit("task", "Write the product spec", "")];
    expect(shown("data model", hits)).toEqual([
      ["Docs", "Data model"],
      ["In the text", "Journal"],
    ]);
  });
});

describe("the words that stand out in a text", () => {
  const marked = (text: string, typed: string) => cutAtWords(text, typed).filter((_, i) => i % 2 === 1);

  it("are every word that was typed, whatever the capitals", () => {
    expect(marked("Copy the Backup, then the backup guide", "guide BACKUP")).toEqual(["Backup", "backup", "guide"]);
    expect(marked("ควรสำรองข้อมูลและกู้คืนเสมอ", "กู้คืน")).toEqual(["กู้คืน"]);
  });

  it("may hold any sign", () => {
    for (const sign of ["C++", "(odd)", "a|b", "100%", "[x]", "\\", "\"q\"", "$1", "-"]) {
      expect(marked(`one ${sign} two`, sign)).toEqual([sign]);
      expect(cutAtWords(`one ${sign} two`, sign).join("")).toBe(`one ${sign} two`);
    }
    expect(cutAtWords("text", " ")).toEqual(["text"]);
  });
});
