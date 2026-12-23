import { Command } from "cmdk";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { isClosed } from "@/features/data/workspace";
import { useWorkspace } from "@/features/shell/shell-context";
import { best, ranker } from "@/lib/rank";
import { StatusMark } from "./status-mark";

type TaskOptionsProps = {
  label: string;
  placeholder: string;
  /** Tasks of this list come first. */
  near?: string | undefined;
  without: readonly string[];
  selected: ReadonlySet<string>;
  onSelect: (id: string) => void;
};

/** There can be thousands, so only the ones that fit best show. */
const MOST = 40;

/** Finds tasks by their title. Goes inside a Popover or a Dialog. */
export function TaskOptions({ label, placeholder, near, without, selected, onSelect }: TaskOptionsProps) {
  const workspace = useWorkspace();
  const [search, setSearch] = useState("");
  // Tasks chosen here keep their place until something is typed.
  const [first] = useState(selected);
  const found = useMemo(() => {
    const fits = ranker(search);
    const score = ({ id, title, listId, statusId }: (typeof workspace.tasks)[number]) => {
      if (without.includes(id)) return 0;
      const category = workspace.status.get(statusId)?.category;
      const closed = category === "done" || category === "cancelled";
      return fits(title) * (first.has(id) ? 4 : 1) * (listId === near ? 2 : 1) * (closed ? 0.9 : 1);
    };
    return best(workspace.tasks, score, MOST).map(({ item }) => item);
  }, [workspace, search, near, without, first]);

  return (
    <Command label={label} loop vimBindings={false} shouldFilter={false}>
      <Command.Input
        autoFocus
        value={search}
        onValueChange={setSearch}
        placeholder={placeholder}
        className="h-10 w-full border-b bg-transparent px-3.5 outline-none placeholder:text-muted-foreground"
      />
      <Command.List aria-multiselectable className="scroll-quiet max-h-70 overflow-y-auto p-1.5">
        <Command.Empty className="px-2.5 py-2 text-muted-foreground">
          {search.trim() ? "No task has that in its title." : "There are no other tasks yet."}
        </Command.Empty>
        {found.map((task) => {
          const status = workspace.status.get(task.statusId);
          const on = selected.has(task.id);
          return (
            <Command.Item
              key={task.id}
              value={task.id}
              aria-checked={on}
              onSelect={() => onSelect(task.id)}
              className="flex min-h-8.5 items-center gap-2.5 rounded-md px-2.5 py-1 select-none data-[selected=true]:bg-accent [&_svg]:size-4 [&_svg]:shrink-0"
            >
              {status && <StatusMark status={status} step={workspace.step.get(status.id)} />}
              <span
                title={task.title}
                className={isClosed(workspace, task) ? "min-w-0 flex-1 truncate text-muted-foreground" : "min-w-0 flex-1 truncate"}
              >
                {task.title}
              </span>
              {task.listId !== near && (
                <span className="max-w-28 shrink-0 truncate text-meta text-muted-foreground">{workspace.list.get(task.listId)?.name}</span>
              )}
              {on && <Check aria-hidden className="stroke-2" />}
            </Command.Item>
          );
        })}
      </Command.List>
    </Command>
  );
}
