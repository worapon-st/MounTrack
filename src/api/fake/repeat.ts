import { addDays, dayNumber, todayKey } from "@/lib/calendar";
import { nextDay } from "@/lib/recurrence";
import { bySortKey, keyAfter, statusesOf } from "../predict";
import type { Task } from "../types.gen";
import { nextId, nextKey, type World } from "./build";

/** Makes the next one of each repeating task that was just finished, as the service does. */
export function finishRepeats(before: World, world: World, ids: string[]): World {
  const isDone = ({ structure, tasks }: World, id: string) => {
    const statusId = tasks.find((task) => task.id === id)?.statusId;
    return structure.statuses.find((status) => status.id === statusId)?.category === "done";
  };
  return [...new Set(ids)].filter((id) => isDone(world, id) && !isDone(before, id)).reduce(makeNext, world);
}

function makeNext(world: World, id: string): World {
  const task = world.tasks.find((candidate) => candidate.id === id);
  if (!task?.repeat) return world;
  for (let later = world.later[id]; later; later = world.later[later]) {
    if (world.tasks.some((candidate) => candidate.id === later)) return world;
  }
  const { rule, date } = task.repeat;
  const due = task.dueDate ?? date;
  const next = nextDay(rule, date, [date, due, todayKey()].sort().at(-1) ?? date);
  if (!next) return world;
  const days = dayNumber(next) - dayNumber(due);
  const sortKey = keyAfter([...world.tasks].sort(bySortKey), id);
  const [made, first] = copy(world, task, days, { sortKey, repeat: { rule, date: next } });
  const all = world.tasks
    .filter((candidate) => candidate.parentId === id)
    .reduce((now, subtask) => copy(now, subtask, days, { parentId: first.id })[0], made);
  return { ...all, later: { ...all.later, [id]: first.id } };
}

function copy(world: World, task: Task, days: number, more: Partial<Task>): [World, Task] {
  const set = statusesOf(world.structure, task.listId);
  const shift = (day: string | null) => day && addDays(day, days);
  const at = new Date().toISOString();
  const made: Task = {
    ...task,
    id: nextId("task"),
    statusId: (set.find((status) => status.category === "notStarted") ?? set[0])?.id ?? task.statusId,
    startDate: shift(task.startDate),
    dueDate: shift(task.dueDate),
    blockedBy: [],
    checklistDone: 0,
    trackedSeconds: 0,
    sortKey: nextKey(),
    createdAt: at,
    updatedAt: at,
    ...more,
  };
  const { description = "", checklist = [] } = world.details[task.id] ?? {};
  const detail = { description, checklist: checklist.map((step) => ({ ...step, id: nextId("step"), done: false })) };
  return [{ ...world, tasks: [...world.tasks, made], details: { ...world.details, [made.id]: detail } }, made];
}
