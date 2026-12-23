import { useEffect, useMemo, useRef, useState } from "react";
import type { Action, Task } from "@/api";
import type { Move } from "@/features/agent/waiting";
import { isClosed } from "@/features/data/workspace";
import { useWorkspace } from "@/features/shell/shell-context";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { addDays, addMonths } from "@/lib/calendar";
import { useToday } from "@/lib/use-today";
import { byDay, dayFor, firstOf, fitting, shift, weeksOf, type Span } from "./days";

interface State {
  span: Span;
  /** A day in the month or week on screen. Null follows today. */
  day: string | null;
  /** The tasks without a date show beside it. */
  tray: boolean;
}

/** Coming back to a tab finds it as I left it, until the app closes. */
const remembered = new Map<string, State>();

/** A day of the largest place can have hundreds. The rest shows when I ask. */
const MANY = 30;

export interface DayTasks {
  day: string;
  tasks: Task[];
  /** What the agent would put on it. */
  moves: readonly Move[];
  /** How many there are besides the ones shown. */
  more: number;
}

export interface Calendar extends State {
  day: string;
  today: string;
  weeks: DayTasks[][];
  without: DayTasks;
  /** The ids on screen, one array for each day. */
  columns: string[][];
  change: (patch: Partial<State>) => void;
  /** To the next month or week, or the one before. */
  turn: (by: number) => void;
  /** Shows all tasks of a day. */
  expand: (day: string) => void;
  /** How many tasks a day of the month has room for. */
  onRoom: (room: number) => void;
  /** This task goes to another day now. It stays in sight there, also on a full day, and gets the focus. */
  follow: (task: Task) => void;
  /** The keys: a day to the side, or a week up or down. The calendar goes along. */
  step: (task: Task | undefined, ids: string[], to: "up" | "down" | "left" | "right") => Action | null;
}

const noMoves: readonly Move[] = [];

/** Which days show, and which tasks are on them. */
export function useCalendar(key: string, tasks: Task[], moves: readonly Move[], sorted: boolean, on: boolean): Calendar {
  const workspace = useWorkspace();
  const today = useToday();
  const [state, setState] = useState<State>(() => remembered.get(key) ?? { span: "month", day: null, tray: false });
  const [room, setRoom] = useState(3);
  const [kept, setKept] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { span, tray } = state;
  const day = state.day ?? today;

  const days = useMemo(() => byDay(tasks, sorted, (task) => isClosed(workspace, task)), [workspace, tasks, sorted]);
  const shown = useMemo(() => {
    const onDay = Map.groupBy(moves, ({ task }) => dayFor(task) ?? "");
    const cut = (of: string, all: Task[], limit: number): DayTasks => {
      const visible = firstOf(all, of === expanded ? all.length : limit, kept);
      return { day: of, tasks: visible, moves: (of && onDay.get(of)) || noMoves, more: all.length - visible.length };
    };
    const weeks = weeksOf(span, day).map((week) =>
      week.map((of) => {
        const all = days.on.get(of) ?? [];
        return cut(of, all, span === "month" ? fitting(all.length, Math.max(0, room - (onDay.get(of)?.length ?? 0))) : MANY);
      }),
    );
    const without = cut("", days.without, MANY);
    const columns = [...weeks.flat(), ...(tray ? [without] : [])].map((one) => one.tasks.map((task) => task.id));
    return { weeks, without, columns };
  }, [days, moves, span, day, tray, room, kept, expanded]);

  // On another day it is another element, so the focus has to go there once the change shows.
  const moved = useRef<{ id: string; from: string } | null>(null);
  useEffect(() => {
    if (!moved.current) return;
    const { id, from } = moved.current;
    const element = document.querySelector<HTMLElement>(`[data-day]:not([data-day="${from}"]) [data-task="${CSS.escape(id)}"]`);
    if (!element) return;
    moved.current = null;
    element.focus();
  }, [shown]);
  const follow = (task: Task) => {
    moved.current = { id: task.id, from: dayFor(task) ?? "" };
    setKept(task.id);
  };

  const change = (patch: Partial<State>) => {
    const next = { ...state, ...patch };
    remembered.set(key, next);
    setState(next);
    setExpanded(null);
  };
  const turn = (by: number) => change({ day: span === "month" ? addMonths(`${day.slice(0, 8)}01`, by) : addDays(day, by * 7) });
  useViewKeys(on ? { page: turn, now: () => change({ day: null }) } : {});

  return {
    ...state,
    ...shown,
    day,
    today,
    change,
    turn,
    expand: (of) => (span === "month" && of !== "" ? change({ span: "week", day: of }) : setExpanded(of)),
    onRoom: setRoom,
    follow,
    step: (task, ids, to) => {
      const from = task && dayFor(task);
      if (!from) return null;
      const by = { up: -7, down: 7, left: -1, right: 1 }[to];
      const next = addDays(from, by);
      follow(task);
      if (!shown.weeks.some((week) => week.some((one) => one.day === next))) change({ day: next });
      return shift(ids, by);
    },
  };
}
