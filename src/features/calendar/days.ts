import type { Action, Task } from "@/api";
import { addDays, dayNumber, monthGrid, weekdayOf } from "@/lib/calendar";

export type Span = "month" | "week";

/** The weeks on screen, Monday first. A month has only the weeks it needs. */
export function weeksOf(span: Span, day: string): string[][] {
  if (span === "week") return [Array.from({ length: 7 }, (_, index) => addDays(day, index - weekdayOf(day)))];
  const month = day.slice(0, 7);
  return monthGrid(day).filter((week) => week.some((other) => other.startsWith(month)));
}

/** A task is on the day it is due. One that only has a start is on that day. */
export const dayFor = (task: Task): string | null => task.dueDate ?? task.startDate;

/** The tasks of each day. The ones with a time come last, the earliest first, unless the view is sorted. Without a date only open ones count: there is nothing left to plan for the others. */
export function byDay(
  tasks: readonly Task[],
  sorted: boolean,
  isClosed: (task: Task) => boolean,
): { on: Map<string, Task[]>; without: Task[] } {
  const on = Map.groupBy(tasks, (task) => dayFor(task) ?? "");
  if (!sorted) {
    for (const [day, all] of on)
      on.set(
        day,
        all.toSorted((a, b) => (a.dueTime ?? "").localeCompare(b.dueTime ?? "")),
      );
  }
  const without = (on.get("") ?? []).filter((task) => !isClosed(task));
  on.delete("");
  return { on, without };
}

/**
 * Puts tasks on another day, or on none. They all move as far as the one that is
 * held, and keep their length. Null when nothing would change.
 */
export function putOn(held: Task, ids: string[], day: string | null): Action | null {
  const from = dayFor(held);
  if (from === day) return null;
  if (day === null)
    return {
      kind: "editTasks",
      ids,
      edits: [
        { set: "start", to: null },
        { set: "due", to: null },
      ],
    };
  if (from === null) return { kind: "editTasks", ids, edits: [{ set: "due", to: day }] };
  return shift(ids, dayNumber(day) - dayNumber(from));
}

export const shift = (ids: string[], days: number): Action => ({ kind: "editTasks", ids, edits: [{ set: "shift", to: days }] });

/** How many tasks fit in `room`, with one line kept to say how many more there are. */
export function fitting(count: number, room: number): number {
  return count <= room ? count : Math.max(0, room - 1);
}

/** The first ones, with the one I just moved among them. */
export function firstOf(tasks: readonly Task[], count: number, keep: string | null): Task[] {
  const first = tasks.slice(0, count);
  const kept = count > 0 && tasks.length > count && tasks.slice(count).find((task) => task.id === keep);
  return kept ? [...first.slice(0, -1), kept] : first;
}
