import { Plus } from "lucide-react";
import { useState } from "react";
import type { AppError } from "@/api";
import { listsIn, type Scope } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import type { Group } from "@/features/views/arrange";

type NewRowProps = { scope: Scope; group: Group; open: boolean; onOpen: () => void; onClose: () => void };

/** Adds tasks at the end of a section, one after another. */
export function NewRow({ scope, group, open, onOpen, onClose }: NewRowProps) {
  const { workspace, write } = useShell();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const listId = group.by === "list" ? group.id : listsIn(workspace, scope)[0]?.id;
  if (!listId) return null;

  if (!open) {
    return (
      <div role="row" className="flex h-11.5 items-center px-1">
        <span role="gridcell">
          <button
            type="button"
            onClick={onOpen}
            className="flex h-8.5 items-center gap-2.5 rounded-md px-2 text-muted-foreground transition-colors duration-150 -outline-offset-2 hover:bg-muted hover:text-foreground"
          >
            <Plus aria-hidden className="size-4 stroke-[1.75]" /> Add task
          </button>
        </span>
      </div>
    );
  }

  async function add(listId: string) {
    if (title.trim() === "") return onClose();
    try {
      setTitle("");
      await write({ kind: "createTask", listId, parentId: null, title, edits: group.edits });
    } catch (reason) {
      setTitle(title);
      setError((reason as AppError).message);
    }
  }

  return (
    <div role="row" className="flex h-11.5 items-center gap-3 border-b px-3">
      <Plus aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
      <span role="gridcell" className="flex min-w-0 flex-1 items-center gap-3">
        <input
          autoFocus
          aria-label={`New task in ${group.name}`}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          placeholder="What needs doing? Enter adds it"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setError(undefined);
          }}
          onBlur={() => title.trim() === "" && onClose()}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") void add(listId);
            else if (event.key === "Escape") onClose();
            else return;
            event.preventDefault();
            event.stopPropagation();
          }}
          className="h-8.5 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
        />
        {error && (
          <span role="alert" className="shrink-0 text-meta text-destructive">
            {error}
          </span>
        )}
      </span>
    </div>
  );
}
