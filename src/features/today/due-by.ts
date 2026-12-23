import type { Task } from "@/api";
import { bySortKey } from "@/api/predict";
import { isClosed, type Workspace } from "@/features/data/workspace";
import { priorities } from "@/features/tasks/names";

/** Open tasks due on this day or before it, the most urgent first. */
export function dueBy(workspace: Workspace, day: string): Task[] {
  return workspace.tasks
    .filter((task) => task.dueDate !== null && task.dueDate <= day && !isClosed(workspace, task))
    .sort(
      (a, b) =>
        priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
        (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
        bySortKey(a, b),
    );
}
