import type { Task } from "@/api";
import { bySortKey } from "@/api/predict";
import { isClosed, tasksIn, type Scope, type Workspace } from "@/features/data/workspace";
import { priorities } from "@/features/tasks/names";

const FAR = "9999";

/** The open task to do first: the earliest due, then the most urgent, then the order I made. */
export function nextUp(workspace: Workspace, scope: Scope): Task | undefined {
  const compare = (a: Task, b: Task) =>
    (a.dueDate ?? FAR).localeCompare(b.dueDate ?? FAR) ||
    priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
    bySortKey(a, b);
  let first: Task | undefined;
  for (const task of tasksIn(workspace, scope)) {
    if (!isClosed(workspace, task) && (!first || compare(task, first) < 0)) first = task;
  }
  return first;
}
