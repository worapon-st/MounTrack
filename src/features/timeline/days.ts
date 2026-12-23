import type { Action, Task, TaskEdit } from "@/api";
import { addDays, dayNumber, formatMonth, formatMonthName, formatShortDay, formatWeekday, weekdayOf } from "@/lib/calendar";

export type Zoom = "day" | "week" | "month";

/** How wide a day is, in pixels. */
export const dayWidth: Record<Zoom, number> = { day: 43, week: 18, month: 6 };

/** The first and the last day of a bar. */
export interface Stretch {
  from: string;
  to: string;
}

/** From the start to the due date. With only one of them it is that day. */
export function stretchOf(task: Task): Stretch | null {
  const from = task.startDate ?? task.dueDate;
  const to = task.dueDate ?? task.startDate;
  return from && to ? { from: from < to ? from : to, to } : null;
}

export const daysIn = ({ from, to }: Stretch) => dayNumber(to) - dayNumber(from) + 1;

/** Which part of a bar is dragged: all of it, its first day or its last. */
export type Grip = "move" | "from" | "to";

/** Where a bar is while it is dragged. It keeps at least one day. */
export function dragged(stretch: Stretch, grip: Grip, days: number): Stretch {
  const { from, to } = stretch;
  if (grip === "move") return { from: addDays(from, days), to: addDays(to, days) };
  if (grip === "from") return { from: addDays(from, Math.min(days, daysIn(stretch) - 1)), to };
  return { from, to: addDays(to, Math.max(days, 1 - daysIn(stretch))) };
}

/** Changes how long a task takes. Null when nothing would change. */
export function resize(task: Task, grip: Grip, days: number): Action | null {
  const now = stretchOf(task);
  return now && setStretch(task, dragged(now, grip, days));
}

/** Gives a task these days. One day is only a due date, unless it had a start. */
export function setStretch(task: Task, { from, to }: Stretch): Action | null {
  const start = from === to && task.startDate === null ? null : from;
  const edits: TaskEdit[] = [];
  if (start !== task.startDate) edits.push({ set: "start", to: start });
  if (to !== task.dueDate) edits.push({ set: "due", to });
  return edits.length > 0 ? { kind: "editTasks", ids: [task.id], edits } : null;
}

/** The earliest start first. What has no date comes last, and only when it is still to be planned. */
export function inOrder(tasks: readonly Task[], sorted: boolean, isClosed: (task: Task) => boolean): Task[] {
  const planned: { task: Task; at: Stretch }[] = [];
  const open: Task[] = [];
  for (const task of tasks) {
    const at = stretchOf(task);
    if (at) planned.push({ task, at });
    else if (!isClosed(task)) open.push(task);
  }
  if (!sorted) planned.sort((a, b) => compare(a.at.from, b.at.from) || compare(a.at.to, b.at.to));
  return [...planned.map(({ task }) => task), ...open];
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** How far one can scroll: whole years, with at least one to spare on both sides. */
export function rangeOf(tasks: readonly Task[], today: string): { first: number; days: number } {
  const year = (day: string) => Number(day.slice(0, 4));
  const now = year(today);
  let [from, to] = [now, now];
  for (const task of tasks) {
    const at = stretchOf(task);
    if (!at) continue;
    from = Math.min(from, year(at.from));
    to = Math.max(to, year(at.to));
  }
  // A mistyped year must not make the page wider than a browser can draw.
  const first = dayNumber(`${String(Math.max(from, now - 100) - 1).padStart(4, "0")}-01-01`);
  const last = dayNumber(`${String(Math.min(to, now + 100, 9998) + 1)}-12-31`);
  return { first, days: last - first + 1 };
}

export interface Mark {
  day: string;
  /** The small word above, for single days. */
  above: string | null;
  label: string;
  /** How many days it is about. */
  days: number;
}

/** The names at the top: every day, every week by its Monday, or every month. */
export function marks(zoom: Zoom, from: string, to: string): Mark[] {
  const found: Mark[] = [];
  if (zoom === "day") {
    for (let day = from; day <= to; day = addDays(day, 1)) {
      const date = Number(day.slice(8));
      found.push({ day, above: formatWeekday(day), label: date === 1 ? formatShortDay(day) : String(date), days: 1 });
    }
  } else if (zoom === "week") {
    for (let day = addDays(from, -weekdayOf(from)); day <= to; day = addDays(day, 7)) {
      found.push({ day, above: null, label: formatShortDay(day), days: 7 });
    }
  } else {
    for (let day = `${from.slice(0, 8)}01`; day <= to;) {
      const next = `${addDays(day, 31).slice(0, 8)}01`;
      const label = day.slice(5, 7) === "01" ? formatMonth(day) : formatMonthName(day);
      found.push({ day, above: null, label, days: dayNumber(next) - dayNumber(day) });
      day = next;
    }
  }
  return found;
}

export interface Box {
  left: number;
  right: number;
  /** The middle of its row. */
  y: number;
}

const OUT = 13;
const HALF_BAR = 14;
const HALF_ROW = 23;

/** A line from the end of one bar to the start of another, in straight parts. */
export function lineBetween(from: Box, to: Box): string {
  const out = from.right + OUT;
  const down = to.y >= from.y ? 1 : -1;
  const start = `M${from.right} ${from.y}H${out}`;
  if (to.left > out) return `${start}V${to.y}H${to.left}`;
  // The bar is right below or above, so the line ends on its edge.
  if (to.right > out) return `${start}V${to.y - down * HALF_BAR}`;
  // It is earlier, so the line goes back between two rows.
  return `${start}V${to.y - down * HALF_ROW}H${to.left - OUT}V${to.y}H${to.left}`;
}
