import { describe, expect, it } from "vitest";
import type { FilterTest, ViewConfig } from "@/api";
import { builder, emptyWorld } from "@/api/fake/build";
import { buildWorkspace, type Scope } from "@/features/data/workspace";
import { arrange } from "./arrange";

const today = "2026-12-22";
const world = structuredClone(emptyWorld);
const make = builder(world);
const space = make.space("Home");
const kitchen = make.list(space, null, "Kitchen");
const garden = make.list(space, null, "Garden");
const size = make.field(space, "Size", "select", ["Small", "Large"]);
const cost = make.field(space, "Cost", "number");
const checked = make.field(space, "Checked", "checkbox");
const [ux = "", large = ""] = [make.tag("ux"), size.options[1]?.id];

make.task(kitchen, "Tap 10", 1, { priority: "low", dueDate: "2026-12-22", tags: [ux], fields: { [size.id]: [large], [cost.id]: 20 } });
make.task(kitchen, "tap 9", 0, { priority: "urgent", dueDate: "2026-12-20", fields: { [checked.id]: true, [cost.id]: 5 } });
const oven = make.task(kitchen, "Oven", 3, { priority: "high" });
make.task(kitchen, "A step", 0, { parentId: oven.id });
make.task(garden, "Hedge", 2, { dueDate: "2027-01-05" });

const workspace = buildWorkspace(world.structure, world.tasks);
const list: Scope = { kind: "list", id: kitchen.id };
const all: Scope = { kind: "space", id: space.id };
const plain: ViewConfig = { filters: [], sort: null, group: null, show: [] };

/** Each group as `name: titles`. */
const show = (scope: Scope, config: Partial<ViewConfig>) =>
  arrange(workspace, scope, { ...plain, ...config }, today).map(
    (group) => `${group.name}: ${group.tasks.map((task) => task.title).join(", ")}`,
  );
const filtered = (by: string, test: FilterTest, ...values: string[]) => show(all, { filters: [{ by, test, values }] })[0]?.slice(11);

describe("arranging tasks", () => {
  it("shows top-level tasks in the order I put them", () => {
    expect(show(list, {})).toEqual(["All tasks: Tap 10, tap 9, Oven"]);
  });

  it("groups a list by its statuses, and a space by what they mean", () => {
    expect(show(list, { group: "status" })).toEqual(["To do: tap 9", "In progress: Tap 10", "Review: ", "Done: Oven"]);
    expect(show(all, { group: "status" })).toEqual(["Not started: tap 9", "Active: Tap 10, Hedge", "Done: Oven"]);
  });

  it("says what a task becomes in each group", () => {
    const edits = (scope: Scope, group: string) => arrange(workspace, scope, { ...plain, group }, today).map((found) => found.edits[0]);
    expect(edits(all, "status")[1]).toEqual({ set: "category", to: "active" });
    expect(edits(list, "status")[0]).toEqual({ set: "status", to: workspace.statusesOf(kitchen.id)[0]?.id });
    expect(edits(all, "list")[1]).toEqual({ set: "list", to: garden.id });
    expect(edits(list, `field:${size.id}`).slice(1)).toEqual([
      { set: "field", to: { id: size.id, value: [large] } },
      { set: "field", to: { id: size.id, value: null } },
    ]);
  });

  it("keeps tasks without a value in a group of their own", () => {
    expect(show(list, { group: `field:${size.id}` })).toEqual(["Small: ", "Large: Tap 10", "No Size: tap 9, Oven"]);
  });

  it.each([
    ["priority", "is", ["urgent", "low"], "Tap 10, tap 9"],
    ["priority", "isNot", ["urgent", "low"], "Oven, Hedge"],
    ["status", "is", ["active"], "Tap 10, Hedge"],
    ["due", "before", ["today"], "tap 9"],
    ["due", "is", ["2026-12-22"], "Tap 10"],
    ["due", "after", ["2026-12-31"], "Hedge"],
    ["due", "empty", [], "Oven"],
    ["tags", "notEmpty", [], "Tap 10"],
    ["title", "contains", ["TAP"], "Tap 10, tap 9"],
    [`field:${cost.id}`, "greater", ["5"], "Tap 10"],
    [`field:${checked.id}`, "is", ["no"], "Tap 10, Oven, Hedge"],
    // Not finished, or about something that was deleted.
    ["due", "before", [], "Tap 10, tap 9, Oven, Hedge"],
    ["tags", "is", ["gone"], "Tap 10, tap 9, Oven, Hedge"],
    ["field:gone", "is", ["x"], "Tap 10, tap 9, Oven, Hedge"],
  ] as const)("%s %s %j leaves %s", (by, test, values, titles) => {
    expect(filtered(by, test, ...values)).toBe(titles);
  });

  it.each([
    ["title", false, "Hedge, Oven, tap 9, Tap 10"],
    ["priority", false, "tap 9, Oven, Tap 10, Hedge"],
    ["priority", true, "Hedge, Tap 10, Oven, tap 9"],
    ["due", false, "tap 9, Tap 10, Hedge, Oven"],
    ["due", true, "Hedge, Tap 10, tap 9, Oven"],
  ] as const)("sorting by %s, descending %s", (by, descending, titles) => {
    expect(show(all, { sort: { by, descending } })).toEqual([`All tasks: ${titles}`]);
  });
});
