import { tasksIn, type Workspace } from "@/features/data/workspace";

/** The order of the view a task was opened from, for its previous and next arrows. */
let order: string[] = [];

export function rememberOrder(ids: string[]) {
  order = ids;
}

/** After a restart, or for a task found another way, that is the order of its list. */
export function orderAround(workspace: Workspace, id: string): string[] {
  if (order.includes(id)) return order.filter((other) => workspace.task.has(other));
  const task = workspace.task.get(id);
  if (!task) return [];
  if (task.parentId) return (workspace.subtasks.get(task.parentId) ?? []).map((subtask) => subtask.id);
  return tasksIn(workspace, { kind: "list", id: task.listId }).map((other) => other.id);
}
