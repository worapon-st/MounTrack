import { Plus } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { Task } from "@/api";
import { useQuickAdd } from "@/features/tasks/use-quick-add";
import type { Group } from "@/features/views/arrange";

type QuickAddProps = {
  group: Group;
  /** The list the task goes to. */
  listId: string;
  /** Whether everything here is in that list, so its name says nothing new. */
  inOneList: boolean;
  onAdded: (id: Task["id"]) => void;
};

/** Makes tasks at the end of a column, one after another. */
export function QuickAdd({ group, listId, inOneList, onAdded }: QuickAddProps) {
  const { title, error, listName, empty, change, clear, add } = useQuickAdd(group, listId, onAdded);
  const [open, setOpen] = useState(false);
  const byKey = useRef(false);
  const errorId = useId();

  function close() {
    setOpen(false);
    clear();
  }

  if (!open) {
    return (
      <button
        ref={(button) => {
          // Closed with a key, so the keyboard goes on from here.
          if (button && byKey.current) button.focus();
          byKey.current = false;
        }}
        type="button"
        aria-label={`Add task to ${group.name}`}
        onClick={() => setOpen(true)}
        className="flex h-8.5 w-full items-center gap-2 rounded-md px-3 text-muted-foreground transition-colors duration-150 -outline-offset-2 hover:bg-foreground/5 hover:text-foreground"
      >
        <Plus aria-hidden className="size-4 stroke-[1.75]" /> Add task
      </button>
    );
  }
  return (
    <div className="grid gap-1.5">
      <textarea
        autoFocus
        rows={1}
        aria-label={`New task in ${group.name}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        placeholder={inOneList ? "What needs doing?" : `New task in ${listName}`}
        value={title}
        onChange={(event) => change(event.target.value)}
        onBlur={() => empty && close()}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            if (!empty) return void add();
          } else if (event.key === "Escape") {
            event.preventDefault();
          } else return;
          byKey.current = true;
          close();
        }}
        className="scroll-quiet field-sizing-content max-h-40 w-full resize-none rounded-lg border border-input bg-card px-3 py-2 font-medium placeholder:font-normal placeholder:text-muted-foreground aria-invalid:border-destructive"
      />
      {error && (
        <p id={errorId} role="alert" className="px-1 text-meta wrap-anywhere text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
