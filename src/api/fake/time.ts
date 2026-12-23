import type { Action, TimeEntry } from "../types.gen";
import { nextId, type World } from "./build";

type TimeAction = Extract<Action, { kind: "startTimer" | "stopTimer" | "addTime" | "editTime" }>;

const seconds = ({ startedAt, endedAt }: TimeEntry) => (endedAt ? (Date.parse(endedAt) - Date.parse(startedAt)) / 1000 : 0);
const now = () => new Date().toISOString();

/** Puts these entries in the world, with the totals and the timer that follow from them. */
export function withTime(world: World, time: TimeEntry[]): World {
  const totals = new Map<string, number>();
  for (const entry of time) totals.set(entry.taskId, (totals.get(entry.taskId) ?? 0) + seconds(entry));
  const tasks = world.tasks.map((task) => {
    const trackedSeconds = Math.round(totals.get(task.id) ?? 0);
    return task.trackedSeconds === trackedSeconds ? task : { ...task, trackedSeconds };
  });
  const timer = time.find((entry) => entry.endedAt === null) ?? null;
  return { ...world, tasks, time, structure: { ...world.structure, timer } };
}

export const stopped = (time: TimeEntry[], when: (entry: TimeEntry) => boolean = () => true) =>
  time.map((entry) => (entry.endedAt === null && when(entry) ? { ...entry, endedAt: now() } : entry));

/** Stops the timer when its task was finished or is gone. */
export function stopHidden(before: World, world: World): World {
  const { timer } = world.structure;
  if (!timer) return world;
  const closed = (at: World) => {
    const status = at.tasks.find((task) => task.id === timer.taskId)?.statusId;
    const category = at.structure.statuses.find(({ id }) => id === status)?.category;
    return category === undefined || category === "done" || category === "cancelled";
  };
  return closed(world) && !closed(before) ? withTime(world, stopped(world.time)) : world;
}

export function actOnTime(world: World, action: TimeAction, refuse: (message: string) => never): { world: World; id: string | null; taskId: string } {
  const { time } = world;
  if (action.kind === "startTimer") {
    const running = time.find((entry) => entry.endedAt === null);
    if (running?.taskId === action.taskId) return { world, id: running.id, taskId: action.taskId };
    const entry = { id: nextId("time"), taskId: action.taskId, startedAt: now(), endedAt: null };
    return { world: withTime(world, [entry, ...stopped(time)]), id: entry.id, taskId: action.taskId };
  }
  if (action.kind === "stopTimer") {
    const running = time.find((entry) => entry.endedAt === null) ?? refuse("No timer is running.");
    return { world: withTime(world, stopped(time)), id: null, taskId: running.taskId };
  }
  const { startedAt, endedAt } = action;
  if (endedAt !== null && endedAt <= startedAt) refuse("It has to end after it starts.");
  if ((endedAt ?? startedAt) > now()) refuse("That is in the future. Only time that has passed can be added.");
  const newestFirst = (a: TimeEntry, b: TimeEntry) => b.startedAt.localeCompare(a.startedAt);
  if (action.kind === "addTime") {
    const entry = { id: nextId("time"), taskId: action.taskId, startedAt, endedAt };
    return { world: withTime(world, [...time, entry].sort(newestFirst)), id: entry.id, taskId: action.taskId };
  }
  const known = time.find(({ id }) => id === action.id) ?? refuse("That item is no longer here. It may be in Trash.");
  const changed = time.map((entry) => (entry === known ? { ...entry, startedAt, endedAt } : entry));
  return { world: withTime(world, changed.sort(newestFirst)), id: null, taskId: known.taskId };
}
