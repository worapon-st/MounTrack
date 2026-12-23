import { addDays, todayKey } from "@/lib/calendar";
import { firstDay } from "@/lib/recurrence";
import type { Action, DocEdit, ItemKind, ProjectEdit, Status, Structure, Task, TaskEdit } from "./types.gen";

export interface Data {
  structure: Structure;
  tasks: Task[];
}

/**
 * What an action does to the data the UI holds, so a change shows before the
 * service has answered. The answer always replaces it. Anything the UI cannot
 * know, such as a new id, is left out. The fake API builds on it too.
 */
export function predict(data: Data, action: Action): Data {
  const { structure, tasks } = data;
  switch (action.kind) {
    case "editTasks":
      return { structure, tasks: editTasks(data, action.ids, action.edits) };
    case "editProject": {
      const edit = <T extends Structure["lists"][number] | Structure["folders"][number]>(item: T): T =>
        item.id === action.item.id
          ? { ...item, project: action.edits.reduce((project, change) => editProject(structure, project, change), item.project) }
          : item;
      return { tasks, structure: { ...structure, folders: structure.folders.map(edit), lists: structure.lists.map(edit) } };
    }
    case "rename":
      return { tasks, structure: change(structure, action.item.kind, action.item.id, { name: action.name }) };
    case "place": {
      const key = collection(action.item.kind);
      if (!key) return data;
      const sortKey = keyAfter(structure[key], action.after);
      return { tasks, structure: change(structure, action.item.kind, action.item.id, { sortKey }) };
    }
    case "editDoc": {
      const docs = structure.docs.map((doc) =>
        doc.id === action.id ? action.edits.reduce((now, edit) => editDoc(structure, now, edit), doc) : doc,
      );
      return { tasks, structure: { ...structure, docs } };
    }
    case "saveView": {
      const { id, scope, layout, config } = action;
      const same = structure.views.find((view) =>
        id ? view.id === id : view.name === null && view.layout === layout && view.scope.kind === scope.kind && view.scope.id === scope.id,
      );
      const views = same
        ? structure.views.map((view) => (view === same ? { ...view, config } : view))
        : [...structure.views, { id: "pending", scope, layout, name: null, config, sortKey: "" }];
      return { tasks, structure: { ...structure, views } };
    }
    case "startTimer": {
      if (structure.timer?.taskId === action.taskId) return data;
      const timer = { id: "pending", taskId: action.taskId, startedAt: new Date().toISOString(), endedAt: null };
      return { structure: { ...structure, timer }, tasks: withTimerDone(data) };
    }
    case "stopTimer":
      return { structure: { ...structure, timer: null }, tasks: withTimerDone(data) };
    case "delete": {
      const gone = new Set(action.items.map((item) => item.id));
      const keep = <T extends { id: string }>(items: T[]) => items.filter((item) => !gone.has(item.id));
      const lists = keep(structure.lists).filter((list) => !gone.has(list.spaceId) && !gone.has(list.folderId ?? ""));
      const live = new Set(lists.map((list) => list.id));
      const docs = without(structure.docs, gone);
      const left = keep(tasks).filter((task) => live.has(task.listId) && !gone.has(task.parentId ?? ""));
      const { timer } = structure;
      return {
        structure: {
          ...structure,
          timer: timer && !gone.has(timer.id) && left.some((task) => task.id === timer.taskId) ? timer : null,
          spaces: keep(structure.spaces),
          folders: keep(structure.folders).filter((folder) => !gone.has(folder.spaceId)),
          lists,
          tags: keep(structure.tags),
          fields: keep(structure.fields).map((field) => ({ ...field, options: keep(field.options) })),
          resources: keep(structure.resources),
          views: keep(structure.views),
          docs,
        },
        tasks: left,
      };
    }
    default:
      return data;
  }
}

/** The time of the timer that stops now belongs to its task. */
function withTimerDone({ structure: { timer }, tasks }: Data): Task[] {
  if (!timer) return tasks;
  const seconds = Math.max(0, Math.round((Date.now() - Date.parse(timer.startedAt)) / 1000));
  return tasks.map((task) => (task.id === timer.taskId ? { ...task, trackedSeconds: task.trackedSeconds + seconds } : task));
}

/** A doc goes with the doc around it. */
function without(docs: Structure["docs"], gone: ReadonlySet<string>): Structure["docs"] {
  const around = new Map(docs.map((doc) => [doc.id, doc.parentId]));
  const isGone = (id: string | null | undefined): boolean => id != null && (gone.has(id) || isGone(around.get(id)));
  return docs.filter((doc) => !isGone(doc.id));
}

type Sorted = "spaces" | "folders" | "lists" | "statuses" | "fields" | "resources" | "views" | "docs";

function collection(kind: ItemKind): Sorted | undefined {
  const names: Partial<Record<ItemKind, Sorted>> = {
    space: "spaces",
    folder: "folders",
    list: "lists",
    status: "statuses",
    field: "fields",
    resource: "resources",
    view: "views",
    doc: "docs",
  };
  return names[kind];
}

function change(structure: Structure, kind: ItemKind, id: string, patch: { name?: string; sortKey?: string }): Structure {
  if (kind === "tag") {
    return { ...structure, tags: structure.tags.map((tag) => (tag.id === id ? { ...tag, ...patch } : tag)) };
  }
  if (kind === "fieldOption") {
    const options = <T extends { id: string }>(all: T[]) => all.map((option) => (option.id === id ? { ...option, ...patch } : option));
    return { ...structure, fields: structure.fields.map((field) => ({ ...field, options: options(field.options) })) };
  }
  const key = collection(kind);
  if (!key) return structure;
  const items = structure[key].map((item) => (item.id === id ? { ...item, ...patch } : item));
  return { ...structure, [key]: items.sort(bySortKey) };
}

/** The statuses a list uses: its own if it has any, or its space's. */
export function statusesOf(structure: Structure, listId: string): Status[] {
  const own = structure.statuses.filter((status) => status.listId === listId);
  if (own.length > 0) return own;
  const spaceId = structure.lists.find((list) => list.id === listId)?.spaceId;
  return structure.statuses.filter((status) => status.listId === null && status.spaceId === spaceId);
}

/** The same choice the service makes: itself, the same name, the same category, or the first. */
export function nearestStatus(set: Status[], wanted: Status | undefined): Status | undefined {
  return (
    set.find((status) => status.id === wanted?.id) ??
    set.find((status) => status.name === wanted?.name && status.category === wanted.category) ??
    set.find((status) => status.category === wanted?.category) ??
    set[0]
  );
}

function editTasks({ structure, tasks }: Data, ids: string[], edits: TaskEdit[]): Task[] {
  const wanted = new Set(ids);
  const changed = new Map<string, Task>();
  const statuses = new Map(structure.statuses.map((status) => [status.id, status]));
  // The rule needs the due date, so it comes last.
  const inOrder = [...edits].sort((a, b) => Number(a.set === "repeat") - Number(b.set === "repeat"));

  for (const task of tasks) {
    if (wanted.has(task.id)) changed.set(task.id, inOrder.reduce((now, edit) => editTask(structure, statuses, now, edit), task));
  }
  const after = edits.find((edit) => edit.set === "after");
  if (after) {
    let before = after.to;
    const sorted = tasks.filter((task) => !wanted.has(task.id));
    for (const id of ids) {
      const task = changed.get(id);
      if (!task || before === id) continue;
      const moved = { ...task, sortKey: keyAfter(sorted, before) };
      changed.set(id, moved);
      sorted.push(moved);
      before = id;
    }
  }
  const list = edits.find((edit) => edit.set === "list");
  return tasks.map((task) => {
    const parent = list && task.parentId ? changed.get(task.parentId) : undefined;
    return changed.get(task.id) ?? (parent && list ? editTask(structure, statuses, task, list, task.parentId) : task);
  });
}

function editTask(
  structure: Structure,
  statuses: Map<string, Status>,
  task: Task,
  edit: TaskEdit,
  parentId: string | null = null,
): Task {
  switch (edit.set) {
    case "title":
      return { ...task, title: edit.to };
    case "status": {
      const status = nearestStatus(statusesOf(structure, task.listId), statuses.get(edit.to));
      return status ? { ...task, statusId: status.id } : task;
    }
    case "category": {
      if (statuses.get(task.statusId)?.category === edit.to) return task;
      const status = statusesOf(structure, task.listId).find(({ category }) => category === edit.to);
      return status ? { ...task, statusId: status.id } : task;
    }
    case "priority":
      return { ...task, priority: edit.to };
    case "start":
      return { ...task, startDate: edit.to };
    case "due":
      return { ...task, dueDate: edit.to, dueTime: edit.to ? task.dueTime : null, repeat: edit.to ? task.repeat : null };
    case "shift": {
      const moved = (day: string | null) => day && addDays(day, edit.to);
      return { ...task, startDate: moved(task.startDate), dueDate: moved(task.dueDate) };
    }
    case "dueTime":
      return { ...task, dueTime: edit.to };
    case "estimate":
      return { ...task, estimateMinutes: edit.to };
    case "repeat": {
      const rule = edit.to;
      if (!rule) return { ...task, repeat: null };
      if (JSON.stringify(rule) === JSON.stringify(task.repeat?.rule)) return task;
      const date = task.dueDate ?? firstDay(rule, todayKey());
      return date ? { ...task, dueDate: date, repeat: { rule, date } } : task;
    }
    case "addTag":
      return { ...task, tags: addTag(structure, task.tags, edit.to) };
    case "removeTag":
      return { ...task, tags: task.tags.filter((id) => id !== edit.to) };
    case "addBlocker":
      return edit.to === task.id || task.blockedBy.includes(edit.to) ? task : { ...task, blockedBy: [...task.blockedBy, edit.to] };
    case "removeBlocker":
      return { ...task, blockedBy: task.blockedBy.filter((id) => id !== edit.to) };
    case "list": {
      if (task.listId === edit.to) return task;
      const status = nearestStatus(statusesOf(structure, edit.to), statuses.get(task.statusId));
      return status ? { ...task, listId: edit.to, parentId, statusId: status.id } : task;
    }
    case "field": {
      const { id, value } = edit.to;
      const others = Object.entries(task.fields).filter(([field]) => field !== id);
      const empty = value === null || value === "" || (Array.isArray(value) && value.length === 0);
      return { ...task, fields: Object.fromEntries(empty ? others : [...others, [id, value]]) };
    }
    default:
      return task;
  }
}

function editDoc(structure: Structure, doc: Structure["docs"][number], edit: DocEdit) {
  switch (edit.set) {
    case "title":
      return { ...doc, title: edit.to };
    case "parent":
      return { ...doc, parentId: edit.to };
    case "addTag":
      return { ...doc, tags: addTag(structure, doc.tags, edit.to) };
    case "removeTag":
      return { ...doc, tags: doc.tags.filter((id) => id !== edit.to) };
    default:
      return doc;
  }
}

function editProject(structure: Structure, project: Structure["lists"][number]["project"], edit: ProjectEdit) {
  switch (edit.set) {
    case "summary":
      return { ...project, summary: edit.to };
    case "description":
      return { ...project, description: edit.to };
    case "status":
      return { ...project, status: edit.to };
    case "priority":
      return { ...project, priority: edit.to };
    case "start":
      return { ...project, startDate: edit.to };
    case "due":
      return { ...project, dueDate: edit.to };
    case "addTag":
      return { ...project, tags: addTag(structure, project.tags, edit.to) };
    case "removeTag":
      return { ...project, tags: project.tags.filter((id) => id !== edit.to) };
  }
}

/** A tag that does not exist yet shows as soon as the service has made it. */
function addTag(structure: Structure, tags: string[], name: string): string[] {
  const tag = structure.tags.find((known) => known.name.toLowerCase() === name.toLowerCase());
  return tag && !tags.includes(tag.id) ? [...tags, tag.id] : tags;
}

/** Keys compare as plain text, never by language rules. */
export function bySortKey(a: { sortKey: string; id: string }, b: { sortKey: string; id: string }): number {
  if (a.sortKey !== b.sortKey) return a.sortKey < b.sortKey ? -1 : 1;
  return a.id < b.id ? -1 : 1;
}

/** A key right after the item with this id, or before all of them. It never reaches the database. */
export function keyAfter(items: { id: string; sortKey: string }[], after: string | null): string {
  const low = items.find((item) => item.id === after)?.sortKey ?? "";
  let high: string | undefined;
  for (const { sortKey } of items) if (sortKey > low && (high === undefined || sortKey < high)) high = sortKey;
  return between(low, high);
}

const FIRST = 32;
const LAST = 127;

function between(low: string, high: string | undefined): string {
  let key = "";
  for (let i = 0; ; i++) {
    const a = i < low.length ? low.charCodeAt(i) : FIRST;
    const b = high !== undefined && i < high.length ? high.charCodeAt(i) : LAST;
    if (b - a > 1) return key + String.fromCharCode((a + b) >> 1);
    key += String.fromCharCode(a);
    if (b > a) high = undefined;
  }
}
