import type { Link } from "@/api";
import type { Workspace } from "@/features/data/workspace";

export type NodeKind = "doc" | "task" | "tag";
export const nodeKinds: readonly NodeKind[] = ["doc", "task", "tag"];

export interface GraphNode {
  id: string;
  kind: NodeKind;
  title: string;
  /** How many others it is linked to. */
  links: number;
}

export interface Graph {
  nodes: GraphNode[];
  edges: { from: string; to: string; suggested?: true }[];
  /** What each node is linked to, the most linked first. */
  near: ReadonlyMap<string, GraphNode[]>;
  /** How many were left out because there are too many to draw. */
  hidden: number;
}

export interface GraphFilter {
  kinds: ReadonlySet<NodeKind>;
  /** Only the tasks of this space, with the docs and tags around them. */
  spaceId: string | null;
  /** Only what has this tag, with what that is linked to. */
  tagId: string | null;
  /** Links that the agent would make. They are drawn, and count for nothing else. */
  suggested?: readonly Link[];
}

/** More than this is a cloud that says nothing and moves slowly. */
export const MOST = 1500;

/** Every doc and tag, and the tasks that are linked or tagged. */
export function buildGraph(workspace: Workspace, links: Link[], filter: GraphFilter, most = MOST): Graph {
  const nodes = new Map<string, GraphNode>();
  const has = (kind: NodeKind) => filter.kinds.has(kind);
  const inSpace = (listId: string) => filter.spaceId === null || workspace.list.get(listId)?.spaceId === filter.spaceId;
  const add = (kind: NodeKind, id: string, title: string) => void (has(kind) && nodes.set(id, { id, kind, title, links: 0 }));

  for (const doc of workspace.structure.docs) add("doc", doc.id, doc.title);
  for (const tag of workspace.structure.tags) add("tag", tag.id, tag.name);
  for (const task of workspace.tasks) if (inSpace(task.listId)) add("task", task.id, task.title);

  const seen = new Set<string>();
  let edges: Graph["edges"] = [];
  const connect = (from: string, to: string) => {
    const key = from < to ? `${from} ${to}` : `${to} ${from}`;
    if (seen.has(key) || !nodes.has(from) || !nodes.has(to)) return;
    seen.add(key);
    edges.push({ from, to });
  };
  for (const { from, to } of links) connect(from.id, to.id);
  for (const item of [...workspace.structure.docs, ...workspace.tasks]) for (const tag of item.tags) connect(item.id, tag);
  // A doc is linked to the docs inside it.
  for (const doc of workspace.structure.docs) if (doc.parentId) connect(doc.parentId, doc.id);

  const joined = new Map<string, string[]>();
  for (const { from, to } of edges) {
    joined.set(from, [...(joined.get(from) ?? []), to]);
    joined.set(to, [...(joined.get(to) ?? []), from]);
  }
  const wished = new Set<string>();
  for (const { from, to } of filter.suggested ?? []) {
    const before = edges.length;
    connect(from.id, to.id);
    const made = edges.length > before && edges.at(-1);
    if (!made) continue;
    made.suggested = true;
    wished.add(from.id).add(to.id);
  }
  for (const node of nodes.values()) node.links = joined.get(node.id)?.length ?? 0;

  let shown = [...nodes.values()].filter((node) => {
    if (wished.has(node.id) && filter.spaceId === null) return true;
    // An unlinked doc is worth seeing. Thousands of unlinked tasks are not.
    if (node.kind === "doc") return filter.spaceId === null || touchesTask(node.id);
    return node.links > 0 && (node.kind === "task" || filter.spaceId === null || touchesTask(node.id));
  });
  if (filter.tagId !== null) {
    const tagged = new Set([filter.tagId]);
    for (const item of [...workspace.structure.docs, ...workspace.tasks]) if (item.tags.includes(filter.tagId)) tagged.add(item.id);
    const around = new Set([...tagged].flatMap((id) => joined.get(id) ?? []));
    shown = shown.filter(({ id }) => tagged.has(id) || around.has(id));
  }
  function touchesTask(id: string) {
    return joined.get(id)?.some((other) => nodes.get(other)?.kind === "task") ?? false;
  }

  const hidden = Math.max(0, shown.length - most);
  shown = shown.sort((a, b) => b.links - a.links || (a.title < b.title ? -1 : 1)).slice(0, most);
  const kept = new Map(shown.map((node) => [node.id, node]));
  edges = edges.filter(({ from, to }) => kept.has(from) && kept.has(to));
  const near = new Map<string, GraphNode[]>(shown.map((node) => [node.id, []]));
  for (const { from, to, suggested } of edges) {
    if (suggested) continue;
    const [a, b] = [kept.get(from), kept.get(to)];
    if (a && b) {
      near.get(from)?.push(b);
      near.get(to)?.push(a);
    }
  }
  for (const others of near.values()) others.sort((a, b) => b.links - a.links);
  return { nodes: shown, edges, near, hidden };
}
