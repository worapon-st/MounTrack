import { useState } from "react";
import type { AppError, Task } from "@/api";
import { useShell } from "@/features/shell/shell-context";
import type { Group } from "@/features/views/arrange";

/** A field that makes one task after another at the end of a group. */
export function useQuickAdd(group: Group, listId: string, onAdded?: (id: Task["id"]) => void) {
  const { workspace, write } = useShell();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();

  async function add() {
    // The field is free for the next title at once. It gets this one back if the change is refused.
    setTitle("");
    try {
      const { id } = await write({ kind: "createTask", listId, parentId: null, title, edits: group.edits });
      if (id) onAdded?.(id);
    } catch (reason) {
      setTitle((now) => now || title);
      setError((reason as AppError).message);
    }
  }

  return {
    title,
    error,
    /** Says where the task goes, for places that hold several lists. */
    listName: workspace.list.get(listId)?.name ?? "",
    empty: title.trim() === "",
    change: (next: string) => {
      setTitle(next.replaceAll("\n", " "));
      setError(undefined);
    },
    clear: () => {
      setTitle("");
      setError(undefined);
    },
    add,
  };
}
