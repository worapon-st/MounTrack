import type { Task } from "@/api";
import type { Shell } from "@/features/shell/shell-context";

/** Finishes a task, or opens it again. */
export function tick({ workspace, run }: Pick<Shell, "workspace" | "run">, task: Task, done: boolean) {
  // A list can do without a status for what is not started.
  const canStart = workspace.statusesOf(task.listId).some((status) => status.category === "notStarted");
  run({ kind: "editTasks", ids: [task.id], edits: [{ set: "category", to: done ? "done" : canStart ? "notStarted" : "active" }] });
}
