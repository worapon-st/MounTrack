import type { Priority, ProgressDay, Task } from "@/api";
import { listsIn, tasksIn, type Scope, type Workspace } from "@/features/data/workspace";
import { priorities, priorityNames } from "@/features/tasks/names";
import { addDays, dayNumber } from "@/lib/calendar";

export interface Point {
  day: string;
  value: number;
}

export interface Progress {
  /** The tasks that count: no subtasks, and none that are cancelled. */
  tasks: Task[];
  scope: number;
  started: number;
  completed: number;
  /** How many are finished by the end of coming days, when each is done on its due date. */
  forecast: Point[];
  /** The last due date of what is still open, also when it has passed. */
  ends: string | null;
  /** Open tasks that have no due date, so the forecast leaves them out. */
  undated: number;
}

/** How far a project is now. */
export function progressNow(workspace: Workspace, scope: Scope, today: string): Progress {
  const category = (task: Task) => workspace.status.get(task.statusId)?.category;
  const tasks = tasksIn(workspace, scope).filter((task) => task.parentId === null && category(task) !== "cancelled");
  const open = tasks.filter((task) => category(task) !== "done");
  const completed = tasks.length - open.length;
  const dues = open.flatMap((task) => task.dueDate ?? []).sort();
  // What is late or due today can be done by the end of tomorrow at the earliest that this line can show.
  const tomorrow = addDays(today, 1);
  const forecast: Point[] = [];
  dues.forEach((due, index) => {
    const day = due < tomorrow ? tomorrow : due;
    if (forecast.at(-1)?.day === day) forecast.pop();
    forecast.push({ day, value: completed + index + 1 });
  });
  return {
    tasks,
    scope: tasks.length,
    started: tasks.filter((task) => category(task) !== "notStarted").length,
    completed,
    forecast,
    ends: dues.at(-1) ?? null,
    undated: open.length - dues.length,
  };
}

/** The days on the chart. It has some width even when a project starts today. */
export function daysOf(
  history: readonly ProgressDay[],
  forecast: readonly Point[],
  start: string | null,
  due: string | null,
  today: string,
) {
  const known = [today, history[0]?.day, start].filter((day) => typeof day === "string");
  const coming = [today, forecast.at(-1)?.day, due].filter((day) => typeof day === "string");
  const to = coming.reduce((a, b) => (a > b ? a : b));
  const from = known.reduce((a, b) => (a < b ? a : b));
  const least = addDays(to, -6);
  return { from: from < least ? from : least, to };
}

/** The past up to today, which is what the app shows now and not what the log last said. */
export function untilToday(history: readonly ProgressDay[], now: Omit<ProgressDay, "day">, from: string, today: string): ProgressDay[] {
  const past = history.filter(({ day }) => day < today);
  const none = { day: from, scope: 0, started: 0, completed: 0 };
  return [
    ...(past[0]?.day === from ? [] : [none]),
    ...past,
    { day: today, scope: now.scope, started: now.started, completed: now.completed },
  ];
}

/** The last thing known on a day. */
export const at = <T extends { day: string }>(points: readonly T[], day: string): T | undefined =>
  points.findLast((point) => point.day <= day);

/** A line through the days, in percent of the chart. It stays level until the day before a change. */
export function pathOf(points: readonly Point[], from: string, to: string, most: number): string {
  const [first, last] = [dayNumber(from), dayNumber(to)];
  const spot = (day: number, value: number) => `${round(((day - first) / (last - first)) * 100)} ${round(100 - (value / most) * 100)}`;
  const spots: string[] = [];
  points.forEach(({ day, value }, index) => {
    const before = points[index - 1];
    const number = dayNumber(day);
    if (before && number - dayNumber(before.day) > 1) spots.push(spot(number - 1, before.value));
    spots.push(spot(number, value));
  });
  return spots.length > 0 ? `M${spots.join("L")}` : "";
}

const round = (value: number) => Math.round(value * 100) / 100;

export type Part = "list" | "tag" | "priority";

export interface Slice {
  id: string;
  name: string;
  done: number;
  total: number;
}

/** The same tasks by list, tag or priority. A task with two tags is in both. */
export function breakdown(workspace: Workspace, scope: Scope, tasks: readonly Task[], by: Part): Slice[] {
  const slices = new Map<string, Slice>();
  const names: [string, string][] =
    by === "list"
      ? listsIn(workspace, scope).map(({ id, name }) => [id, name])
      : by === "tag"
        ? [...workspace.structure.tags.map(({ id, name }): [string, string] => [id, name]), ["", "No tag"]]
        : priorities.map((priority: Priority) => [priority, priorityNames[priority]]);
  for (const [id, name] of names) slices.set(id, { id, name, done: 0, total: 0 });
  for (const task of tasks) {
    const done = workspace.status.get(task.statusId)?.category === "done";
    const ids = by === "list" ? [task.listId] : by === "priority" ? [task.priority] : task.tags.length > 0 ? task.tags : [""];
    for (const id of ids) {
      const slice = slices.get(id);
      if (!slice) continue;
      slice.total += 1;
      if (done) slice.done += 1;
    }
  }
  return [...slices.values()].filter(({ total }) => total > 0);
}
