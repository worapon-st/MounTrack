import { useState } from "react";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { useShell } from "@/features/shell/shell-context";
import type { TaskView } from "@/features/tasks/use-task-view";

/** Changes a title in its own row, one at a time. F2 starts it. */
export function useRenaming(view: TaskView) {
  const { run } = useShell();
  const [renaming, start] = useState<string | null>(null);
  useViewKeys({ rename: () => start(view.current) });

  function finish(id: string, title: string | null) {
    view.askFocus();
    start(null);
    if (title) run({ kind: "editTasks", ids: [id], edits: [{ set: "title", to: title }] });
  }
  return {
    start,
    /** For the row of this task. Null when its title is not being changed. */
    onRename: (id: string) => (renaming === id ? (title: string | null) => finish(id, title) : null),
  };
}
