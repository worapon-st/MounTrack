import { describe, expect, it } from "vitest";
import { createFakeApi } from "./fake";
import { bySortKey, keyAfter, predict, statusesOf, type Data } from "./predict";

async function demo(): Promise<Data> {
  const api = createFakeApi("demo");
  return { structure: await api.load.structure(), tasks: await api.load.tasks() };
}
const find = (data: Data, title: string) => {
  const task = data.tasks.find((candidate) => candidate.title === title);
  if (!task) throw new Error(`No task ${title}`);
  return task;
};

describe("keyAfter", () => {
  it("always finds a place, also in the same gap again and again", () => {
    const items = ["a0", "a1", "a2"].map((sortKey) => ({ id: sortKey, sortKey }));
    for (let i = 0; i < 300; i++) items.push({ id: `new-${i}`, sortKey: keyAfter(items, i % 2 ? `new-${i - 1}` : "a0") });
    const keys = items.map((item) => item.sortKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keyAfter(items, null) < "a0").toBe(true);
    expect([...items].sort(bySortKey)[0]?.id).toBe("a0");
  });
});

describe("predict", () => {
  it("moves several tasks after another and keeps their order", async () => {
    const data = await demo();
    const [first, second, target] = ["Export docs to Markdown", "Design the command palette", "Choose the doc editor"].map((t) => find(data, t));
    if (!first || !second || !target) throw new Error("missing");
    const after = predict(data, { kind: "editTasks", ids: [first.id, second.id], edits: [{ set: "after", to: target.id }] });
    const order = [...after.tasks].sort(bySortKey).map((task) => task.id);
    const at = order.indexOf(target.id);
    expect(order.slice(at, at + 3)).toEqual([target.id, first.id, second.id]);
  });

  it("keeps Review when the category stays the same, and gives the first status of another", async () => {
    const data = await demo();
    const task = find(data, "Choose the doc editor");
    const name = (d: Data) => d.structure.statuses.find((s) => s.id === find(d, task.title).statusId)?.name;
    expect(name(predict(data, { kind: "editTasks", ids: [task.id], edits: [{ set: "category", to: "active" }] }))).toBe("Review");
    expect(name(predict(data, { kind: "editTasks", ids: [task.id], edits: [{ set: "category", to: "done" }] }))).toBe("Done");
  });

  it("takes subtasks along to another list, with a status that list has", async () => {
    const data = await demo();
    const task = find(data, "Write SQLite migrations");
    const other = data.structure.lists.find((list) => list.name === "Reading list");
    if (!other) throw new Error("missing");
    const moved = predict(data, { kind: "editTasks", ids: [task.id], edits: [{ set: "list", to: other.id }] });
    const family = moved.tasks.filter((t) => t.id === task.id || t.parentId === task.id);
    expect(family.length).toBeGreaterThan(1);
    const allowed = statusesOf(moved.structure, other.id).map((status) => status.id);
    for (const member of family) {
      expect(member.listId).toBe(other.id);
      expect(allowed).toContain(member.statusId);
    }
  });

  it("hides what is inside a deleted folder", async () => {
    const data = await demo();
    const folder = data.structure.folders[0];
    if (!folder) throw new Error("missing");
    const after = predict(data, { kind: "delete", items: [{ kind: "folder", id: folder.id }] });
    expect(after.structure.lists.some((list) => list.folderId === folder.id)).toBe(false);
    expect(after.tasks.some((task) => task.title === "Write SQLite migrations")).toBe(false);
  });
});
