import { describe, expect, it } from "vitest";
import type { Action, Suggestion } from "@/api";
import { builder, emptyWorld } from "@/api/fake/build";
import { buildWorkspace } from "@/features/data/workspace";
import { changesOf, groupSuggestions, linksOf } from "./describe";
import { sortWaiting } from "./waiting";

const world = structuredClone(emptyWorld);
const make = builder(world);
const office = make.list(make.space("Work"), null, "Office");
const report = make.task(office, "Report", 0, { dueDate: "2026-12-20" });
const plan = make.doc("Plan");
const workspace = buildWorkspace(world.structure, world.tasks);
const TODAY = "2026-12-24";

let count = 0;
const suggest = (title: string, action: Action, more: Partial<Suggestion> = {}): Suggestion => ({
  id: `s${(count += 1)}`,
  run: "run",
  conversation: "talk",
  state: "waiting",
  title,
  reason: "Because.",
  action,
  item: null,
  sources: [],
  outOfDate: null,
  createdAt: "2026-12-24T08:00:00Z",
  ...more,
});
const move = (id: string, title: string, to: string) => suggest(title, { kind: "editTasks", ids: [id], edits: [{ set: "due", to }] });
const add = (title: string, parentId: string | null) => suggest(title, { kind: "createTask", listId: office.id, parentId, title, edits: [] });

describe("suggestions in words", () => {
  it("makes one decision of tasks that move to the same day", () => {
    const groups = groupSuggestions([move(report.id, "Report", "2026-12-28"), move("other", "Other", "2026-12-28"), move("third", "Third", "2026-12-29")], workspace, TODAY);
    expect(groups.map(({ title }) => title)).toEqual(["Move 2 tasks to Mon 28 Dec", "Move “Third” to Tue 29 Dec"]);
  });

  it("keeps requests apart", () => {
    const again = { ...move("other", "Other", "2026-12-28"), run: "later" };
    expect(groupSuggestions([move(report.id, "Report", "2026-12-28"), again], workspace, TODAY)).toHaveLength(2);
  });

  it("puts new subtasks of a task together", () => {
    const [group] = groupSuggestions([add("One", report.id), add("Two", report.id)], workspace, TODAY);
    expect(group).toMatchObject({ title: "Add 2 subtasks to “Report”", short: "2 new subtasks" });
  });

  it("says what a value is now and what it would be", () => {
    expect(changesOf(move(report.id, "Report", "2026-12-28"), workspace, TODAY)).toMatchObject([{ name: "Due date", from: "Sun 20 Dec", to: "Mon 28 Dec" }]);
  });

  it("finds the links that a text would make, each once and never to itself", () => {
    const text = `See [[task:${report.id}|Report]], [[task:${report.id}|it]] and [[doc:${plan.id}|this]].`;
    expect(linksOf(suggest("Plan", { kind: "appendToDoc", id: plan.id, text }))).toEqual([{ from: { kind: "doc", id: plan.id }, to: { kind: "task", id: report.id } }]);
  });
});

describe("suggestions in their place", () => {
  it("sorts them by the thing they belong to", () => {
    const waiting = sortWaiting([move(report.id, "Report", "2026-12-28"), add("One", report.id), add("New", null)], workspace);
    expect(waiting.tasks.get(report.id)).toHaveLength(1);
    expect(waiting.subtasks.get(report.id)).toHaveLength(1);
    expect(waiting.all).toHaveLength(3);
    expect(waiting.ghosts.map(({ task }) => task.title)).toEqual(["New"]);
  });
});
