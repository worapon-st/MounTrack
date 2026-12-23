import { Plus } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { AppError, Task } from "@/api";
import { useShell } from "@/features/shell/shell-context";
import type { Group } from "@/features/views/arrange";

type QuickAddProps = {
  group: Group;
  /** The list the task goes to. */
  listId: string;
  onAdded: (id: Task["id"]) => void;
};

/** Makes tasks at the end of a column, one after another. */
export function QuickAdd({ group, listId, onAdded }: QuickAddProps) {
  const { write } = useShell();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const byKey = useRef(false);
  const errorId = useId();

  async function add() {
    // The field is free for the next title at once. It gets this one back if the change is refused.
    setTitle("");
    try {
      const { id } = await write({ kind: "createTask", listId, parentId: null, title, edits: group.edits });
      if (id) onAdded(id);
    } catch (reason) {
      setTitle((now) => now || title);
      setError((reason as AppError).message);
    }
  }

  function close() {
    setOpen(false);
    setTitle("");
    setError(undefined);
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
        placeholder="What needs doing?"
        value={title}
        onChange={(event) => {
          setTitle(event.target.value.replaceAll("\n", " "));
          setError(undefined);
        }}
        onBlur={() => title.trim() === "" && close()}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            if (title.trim() !== "") return void add();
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
