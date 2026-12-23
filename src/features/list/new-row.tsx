import { Plus } from "lucide-react";
import { listsIn, type Scope } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { useQuickAdd } from "@/features/tasks/use-quick-add";
import type { Group } from "@/features/views/arrange";

type NewRowProps = { scope: Scope; group: Group; open: boolean; onOpen: () => void; onClose: () => void };

/** Adds tasks at the end of a section, one after another. */
export function NewRow({ scope, group, open, onOpen, onClose }: NewRowProps) {
  const { workspace } = useShell();
  const listId = group.by === "list" ? group.id : (listsIn(workspace, scope)[0]?.id ?? "");
  const { title, error, listName, empty, change, add } = useQuickAdd(group, listId);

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

  return (
    <div role="row" className="flex h-11.5 items-center gap-3 border-b px-3">
      <Plus aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
      <span role="gridcell" className="flex min-w-0 flex-1 items-center gap-3">
        <input
          autoFocus
          aria-label={`New task in ${group.name}`}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          placeholder={scope.kind === "list" || group.by === "list" ? "What needs doing? Enter adds it" : `New task in ${listName}. Enter adds it`}
          value={title}
          onChange={(event) => change(event.target.value)}
          onBlur={() => empty && onClose()}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") void (empty ? onClose() : add());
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
