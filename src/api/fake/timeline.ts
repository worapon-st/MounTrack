import type { Action, FieldValue, Happened, SearchHit, Task, TimeEntry, TimelineEntry } from "../types.gen";
import { nextId, type World } from "./build";

/** A line in the activity of a task. The oldest come first. */
export interface Told extends TimelineEntry {
  taskId: string;
}

type CommentAction = Extract<Action, { kind: "addComment" | "editComment" }>;

export const line = (taskId: string, what: Happened, at = new Date().toISOString(), byAi = false): Told => ({ id: nextId("line"), taskId, at, byAi, what });

export const commentIn = ({ timeline }: World, id: string) => {
  const found = timeline.find((told) => told.id === id);
  return found?.what.kind === "comment" ? { taskId: found.taskId, body: found.what.body } : undefined;
};

export function actOnComment(world: World, action: CommentAction, refuse: (message: string) => never): { world: World; id: string | null; body: string } {
  const body = action.body.trim() || refuse("Write something first.");
  if (action.kind === "addComment") {
    const told = line(action.taskId, { kind: "comment", body, edited: false });
    return { id: told.id, body, world: { ...world, timeline: [...world.timeline, told] } };
  }
  const known = commentIn(world, action.id) ?? refuse("That item is no longer here. It may be in Trash.");
  if (known.body === body) return { id: null, body, world };
  const timeline = world.timeline.map((told): Told => (told.id === action.id ? { ...told, what: { kind: "comment", body, edited: true } } : told));
  return { id: null, body, world: { ...world, timeline } };
}

/** Adds what is different now to the activity of every task it is about, as the log of the service does. */
export function tell(before: World, after: World, byAi = false): World {
  const old = new Map(before.tasks.map((task) => [task.id, task]));
  const isNew = (id: string | null) => id !== null && !old.has(id);
  const told: Told[] = [];
  const add = (taskId: string, what: Happened) => told.push(line(taskId, what, undefined, byAi));
  for (const task of after.tasks) {
    const was = old.get(task.id);
    if (!was) {
      add(task.id, { kind: "task", action: after.timeline.some((known) => known.taskId === task.id) ? "restore" : "create" });
      if (task.parentId && !isNew(task.parentId)) add(task.parentId, { kind: "subtask", title: task.title, action: "create", done: false });
      continue;
    }
    if (task !== was) differences(before, after, was, task).forEach((what) => add(task.id, what));
    if (task.parentId && category(after, task) === "done" && category(before, was) !== "done") {
      add(task.parentId, { kind: "subtask", title: task.title, action: "update", done: true });
    }
    stepsOf(before, after, task.id).forEach((what) => add(task.id, what));
  }
  for (const task of before.tasks) {
    if (task.parentId && !after.tasks.some(({ id }) => id === task.id) && after.tasks.some(({ id }) => id === task.parentId)) {
      add(task.parentId, { kind: "subtask", title: task.title, action: "delete", done: false });
    }
  }
  if (after.time !== before.time) {
    for (const entry of after.time) {
      const what = timed(before.time.find(({ id }) => id === entry.id), entry);
      if (what) add(entry.taskId, what);
    }
  }
  return told.length > 0 ? { ...after, timeline: [...after.timeline, ...told] } : after;
}

const category = ({ structure }: World, { statusId }: Task) => structure.statuses.find(({ id }) => id === statusId)?.category ?? null;

function differences(before: World, after: World, was: Task, now: Task): Happened[] {
  const found: Happened[] = [];
  const nameIn = (list: { id: string; name: string }[], id: string) => list.find((item) => item.id === id)?.name ?? null;
  const statuses = [...after.structure.statuses, ...before.structure.statuses];
  if (now.title !== was.title) found.push({ kind: "title", from: was.title, to: now.title });
  if (before.details[now.id]?.description !== after.details[now.id]?.description) found.push({ kind: "description" });
  if (now.statusId !== was.statusId) {
    found.push({ kind: "status", from: nameIn(statuses, was.statusId), to: nameIn(statuses, now.statusId), category: category(after, now) });
  }
  if (now.priority !== was.priority) found.push({ kind: "priority", from: was.priority, to: now.priority });
  if (now.startDate !== was.startDate) found.push({ kind: "start", from: was.startDate, to: now.startDate });
  if (now.dueDate !== was.dueDate) found.push({ kind: "due", from: was.dueDate, to: now.dueDate });
  if (now.dueTime !== was.dueTime) found.push({ kind: "dueTime", from: was.dueTime, to: now.dueTime });
  if (now.estimateMinutes !== was.estimateMinutes) found.push({ kind: "estimate", from: was.estimateMinutes, to: now.estimateMinutes });
  if (JSON.stringify(now.repeat?.rule) !== JSON.stringify(was.repeat?.rule)) found.push({ kind: "repeat", to: now.repeat?.rule ?? null });
  if (now.listId !== was.listId) found.push({ kind: "list", from: nameIn(before.structure.lists, was.listId), to: nameIn(after.structure.lists, now.listId) });
  for (const [id, added] of between(was.tags, now.tags)) found.push({ kind: "tag", name: nameIn([...after.structure.tags, ...before.structure.tags], id), added });
  for (const [id, added] of between(was.blockedBy, now.blockedBy)) {
    found.push({ kind: "blocker", title: [...after.tasks, ...before.tasks].find((task) => task.id === id)?.title ?? null, added });
  }
  for (const field of after.structure.fields) {
    const [from, to] = [was.fields[field.id], now.fields[field.id]];
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    const named = (value: FieldValue | undefined) =>
      Array.isArray(value) ? field.options.filter(({ id }) => value.includes(id)).map(({ name }) => name) : (value ?? null);
    found.push({ kind: "field", name: field.name, from: named(from), to: named(to) });
  }
  return found;
}

const between = (from: string[], to: string[]): [id: string, added: boolean][] => [
  ...from.filter((id) => !to.includes(id)).map((id): [string, boolean] => [id, false]),
  ...to.filter((id) => !from.includes(id)).map((id): [string, boolean] => [id, true]),
];

function stepsOf(before: World, after: World, task: string): Happened[] {
  const [from, to] = [before.details[task]?.checklist ?? [], after.details[task]?.checklist ?? []];
  if (from === to) return [];
  const gone = from.filter(({ id }) => !to.some((step) => step.id === id));
  return [
    ...gone.map(({ text }): Happened => ({ kind: "checklistItem", text, action: "delete", done: false })),
    ...to.flatMap(({ id, text, done }): Happened[] => {
      const was = from.find((step) => step.id === id);
      if (!was) return [{ kind: "checklistItem", text, action: "create", done: false }];
      return done && !was.done ? [{ kind: "checklistItem", text, action: "update", done: true }] : [];
    }),
  ];
}

const seconds = ({ startedAt, endedAt }: TimeEntry) => (endedAt ? Math.floor((Date.parse(endedAt) - Date.parse(startedAt)) / 1000) : 0);

function timed(was: TimeEntry | undefined, now: TimeEntry): Happened | null {
  if (!was) return now.endedAt === null ? { kind: "timerStarted" } : { kind: "time", action: "create", seconds: seconds(now) };
  if (was.endedAt === null && now.endedAt !== null) return { kind: "timerStopped", seconds: seconds(now) };
  if (was.startedAt === now.startedAt && was.endedAt === now.endedAt) return null;
  return { kind: "time", action: "update", seconds: seconds(now) };
}

/** Comments are found as their task, and a task that is found already is not found twice. */
export function withComments(world: World, hits: SearchHit[], find: (text: string) => string | null): SearchHit[] {
  const all = [...hits];
  for (const { taskId, what } of world.timeline) {
    const task = world.tasks.find(({ id }) => id === taskId);
    const text = what.kind === "comment" && task ? find(what.body) : null;
    if (task && text !== null && !all.some(({ item }) => item.id === taskId)) all.push({ item: { kind: "task", id: taskId }, title: task.title, text });
  }
  return all;
}
