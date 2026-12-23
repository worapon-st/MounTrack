import type { Doc, Field, Folder, ItemRef, List, Space, Status, Structure, Tag, Task } from "@/api";
import { bySortKey } from "@/api/predict";
import { activeSteps } from "@/features/tasks/status-mark";

/** A space, a folder or a list: anything that has views. */
export type Scope = { kind: "space" | "folder" | "list"; id: string };

/** The loaded data with quick ways to look things up. Built once per change. */
export interface Workspace {
  structure: Structure;
  /** In the order I put them. */
  tasks: Task[];
  task: ReadonlyMap<string, Task>;
  space: ReadonlyMap<string, Space>;
  folder: ReadonlyMap<string, Folder>;
  list: ReadonlyMap<string, List>;
  status: ReadonlyMap<string, Status>;
  tag: ReadonlyMap<string, Tag>;
  field: ReadonlyMap<string, Field>;
  doc: ReadonlyMap<string, Doc>;
  /** Docs in order, by the id of the doc around them. The outer ones are under "". */
  docsIn: ReadonlyMap<string, Doc[]>;
  /** Subtasks in order, by the id of their task. */
  subtasks: ReadonlyMap<string, Task[]>;
  /** The tasks that wait for a task, by its id. */
  waiting: ReadonlyMap<string, Task[]>;
  /** The statuses a list uses, in order. */
  statusesOf: (listId: string) => Status[];
  /** How full the ring of each active status is. */
  step: ReadonlyMap<string, number>;
}

export function buildWorkspace(structure: Structure, loaded: Task[]): Workspace {
  const tasks = loaded.toSorted(bySortKey);
  const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((item) => [item.id, item]));
  const subtasks = new Map<string, Task[]>();
  for (const task of tasks) {
    if (task.parentId) subtasks.set(task.parentId, [...(subtasks.get(task.parentId) ?? []), task]);
  }

  const waiting = new Map<string, Task[]>();
  for (const task of tasks) {
    for (const id of task.blockedBy) waiting.set(id, [...(waiting.get(id) ?? []), task]);
  }

  const docsIn = new Map<string, Doc[]>();
  for (const doc of structure.docs.toSorted(bySortKey)) {
    docsIn.set(doc.parentId ?? "", [...(docsIn.get(doc.parentId ?? "") ?? []), doc]);
  }

  const list = byId(structure.lists);
  const statuses = new Map<string, Status[]>();
  for (const status of structure.statuses) {
    const owner = status.listId ?? status.spaceId;
    statuses.set(owner, [...(statuses.get(owner) ?? []), status]);
  }
  return {
    structure,
    tasks,
    task: byId(tasks),
    space: byId(structure.spaces),
    folder: byId(structure.folders),
    list,
    status: byId(structure.statuses),
    tag: byId(structure.tags),
    field: byId(structure.fields),
    doc: byId(structure.docs),
    docsIn,
    subtasks,
    waiting,
    statusesOf: (listId) => statuses.get(listId) ?? statuses.get(list.get(listId)?.spaceId ?? "") ?? [],
    step: activeSteps(structure.statuses),
  };
}

/** The lists in a place, in the order of the sidebar. */
export function listsIn({ structure }: Workspace, scope: Scope): List[] {
  if (scope.kind === "list") return structure.lists.filter((list) => list.id === scope.id);
  if (scope.kind === "folder") return structure.lists.filter((list) => list.folderId === scope.id);
  const own = structure.lists.filter((list) => list.spaceId === scope.id);
  const order = new Map(structure.folders.map((folder, index) => [folder.id, index]));
  const position = (list: List) => (list.folderId ? (order.get(list.folderId) ?? 0) : order.size);
  return own.sort((a, b) => position(a) - position(b));
}

/** The tasks a view of this place shows. Subtasks show inside their task. */
export function tasksIn(workspace: Workspace, scope: Scope): Task[] {
  const lists = new Set(listsIn(workspace, scope).map((list) => list.id));
  return workspace.tasks.filter((task) => task.parentId === null && lists.has(task.listId));
}

export function isClosed(workspace: Workspace, task: Task): boolean {
  const category = workspace.status.get(task.statusId)?.category;
  return category === "done" || category === "cancelled";
}

/** Subtasks and checklist items together, for the “2 of 4” on a card. */
export function progressOf(workspace: Workspace, task: Task): { done: number; total: number } {
  const children = workspace.subtasks.get(task.id) ?? [];
  return {
    done: task.checklistDone + children.filter((child) => isClosed(workspace, child)).length,
    total: task.checklistTotal + children.length,
  };
}

/** The docs around a doc, outermost first. */
export function docsAround(workspace: Pick<Workspace, "doc">, id: string): Doc[] {
  const parent = workspace.doc.get(workspace.doc.get(id)?.parentId ?? "");
  return parent ? [...docsAround(workspace, parent.id), parent] : [];
}

/** The places around an item, outermost first: space, folder, list. */
export function pathOf(workspace: Workspace, { kind, id }: ItemRef): { kind: Scope["kind"]; id: string; name: string }[] {
  if (kind === "task") {
    const list = workspace.task.get(id)?.listId;
    return list ? pathOf(workspace, { kind: "list", id: list }) : [];
  }
  const list = kind === "list" ? workspace.list.get(id) : undefined;
  const folder = workspace.folder.get(kind === "folder" ? id : (list?.folderId ?? ""));
  const space = workspace.space.get(kind === "space" ? id : (list?.spaceId ?? folder?.spaceId ?? ""));
  return [
    space && { kind: "space" as const, id: space.id, name: space.name },
    folder && { kind: "folder" as const, id: folder.id, name: folder.name },
    list && { kind: "list" as const, id: list.id, name: list.name },
  ].filter((place) => place !== undefined);
}
