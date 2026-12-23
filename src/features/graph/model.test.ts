import { describe, expect, it } from "vitest";
import type { Link } from "@/api";
import { builder, emptyWorld } from "@/api/fake/build";
import { buildWorkspace } from "@/features/data/workspace";
import { buildGraph, nodeKinds, type GraphFilter } from "./model";

/** Two spaces. "Plan" links to a task in each, and holds "Notes". */
const world = structuredClone(emptyWorld);
const make = builder(world);
const [work, home] = [make.space("Work"), make.space("Home")];
const [office, garden] = [make.list(work, null, "Office"), make.list(home, null, "Garden")];
const [green, unused] = [make.tag("green"), make.tag("unused")];
const report = make.task(office, "Report");
const dig = make.task(garden, "Dig", 0, { tags: [green] });
make.task(garden, "Alone");
const plan = make.doc("Plan");
const notes = make.doc("Notes", "", plan);
const lonely = make.doc("Lonely");
const workspace = buildWorkspace(world.structure, world.tasks);

const link = (from: string, to: string): Link => ({ from: { kind: "doc", id: from }, to: { kind: "task", id: to } });
const links = [link(plan.id, report.id), link(plan.id, dig.id), link(dig.id, plan.id), link(plan.id, "deleted")];
const graph = (filter: Partial<GraphFilter> = {}, most?: number) =>
  buildGraph(workspace, links, { kinds: new Set(nodeKinds), spaceId: null, tagId: null, ...filter }, most);
const titles = ({ nodes }: ReturnType<typeof graph>) => nodes.map((node) => node.title);

describe("the graph", () => {
  it("shows every doc, and only the tasks and tags that are linked", () => {
    expect(titles(graph())).toEqual(["Plan", "Dig", "Notes", "Report", "green", "Lonely"]);
    expect(graph().nodes.some((node) => node.id === unused)).toBe(false);
  });

  it("draws a suggested link, and counts it for nothing", () => {
    const suggested = [link(notes.id, report.id), link(plan.id, report.id)];
    const { edges, near } = graph({ suggested });
    expect(edges.filter((edge) => edge.suggested)).toEqual([{ from: notes.id, to: report.id, suggested: true }]);
    expect(near.get(notes.id)?.map((node) => node.id)).toEqual([plan.id]);
  });

  it("draws one line between two items, whichever links to the other", () => {
    const { edges, nodes, near } = graph();
    expect(edges).toHaveLength(4);
    expect(nodes.find((node) => node.id === plan.id)?.links).toBe(3);
    expect(near.get(plan.id)?.map((node) => node.title)).toEqual(["Dig", "Report", "Notes"]);
    expect(near.get(notes.id)?.map((node) => node.id)).toEqual([plan.id]);
    expect(near.get(lonely.id)).toEqual([]);
  });

  it("leaves out a kind, and what was only linked to that kind", () => {
    expect(titles(graph({ kinds: new Set(["doc", "tag"]) }))).toEqual(["Notes", "Plan", "Lonely"]);
  });

  it("shows one space with the docs and tags around its tasks", () => {
    expect(titles(graph({ spaceId: home.id }))).toEqual(["Dig", "Plan", "green"]);
  });

  it("shows one tag with what is linked to its items", () => {
    expect(titles(graph({ tagId: green }))).toEqual(["Plan", "Dig", "green"]);
  });

  it("keeps the most linked items when there are too many", () => {
    const small = graph({}, 2);
    expect(titles(small)).toEqual(["Plan", "Dig"]);
    expect(small.hidden).toBe(4);
    expect(small.edges).toHaveLength(1);
    expect(small.near.get(plan.id)?.map((node) => node.title)).toEqual(["Dig"]);
  });
});
