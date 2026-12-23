import { useMemo } from "react";
import type { Task } from "@/api";
import { Checkbox } from "@/components/ui/checkbox";
import { useShown } from "@/components/ui/use-shown";
import { isClosed, tasksIn } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { TargetIcon } from "@/features/tabs/targets";
import { PropertyValue } from "@/features/tasks/property-value";
import { tick } from "@/features/tasks/tick";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import type { LinkTarget } from "@/lib/links";

/** The tasks a list has now, inside a doc. They can be ticked there. */
export function TaskListBlock({ target }: { target: LinkTarget }) {
  const { workspace, open } = useShell();
  const list = workspace.list.get(target.id);
  const tasks = useMemo(() => {
    const all = tasksIn(workspace, { kind: "list", id: target.id });
    return [...all.filter((task) => !isClosed(workspace, task)), ...all.filter((task) => isClosed(workspace, task))];
  }, [workspace, target.id]);
  const { limit, more } = useShown(tasks.length, 10);
  if (!list) {
    return (
      <p className="rounded-lg border px-4 py-3 text-ui text-muted-foreground">The list “{target.label}” is not here any more.</p>
    );
  }
  return (
    <section aria-label={`Tasks of ${list.name}`} className="rounded-lg border px-4 pt-2.5 pb-2 text-ui">
      <button
        type="button"
        onClick={() => open({ kind: "list", id: list.id })}
        className="flex max-w-full items-center gap-2 rounded-sm py-1 font-medium underline-offset-4 hover:underline"
      >
        <TargetIcon target={{ kind: "list", id: list.id }} workspace={workspace} />
        <span className="truncate">{list.name}</span>
      </button>
      {tasks.length === 0 && <p className="py-1.5 text-muted-foreground">No tasks yet</p>}
      <ul>
        {tasks.slice(0, limit).map((task) => (
          <TaskLine key={task.id} task={task} />
        ))}
      </ul>
      {more && <div className="pt-1">{more}</div>}
    </section>
  );
}

function TaskLine({ task }: { task: Task }) {
  const shell = useShell();
  const { workspace, open } = shell;
  const today = useToday();
  const closed = isClosed(workspace, task);
  return (
    <li className="flex min-h-8.5 items-center gap-2.75">
      <Checkbox hideLabel label={`Done: ${task.title}`} checked={closed} onCheckedChange={(done) => tick(shell, task, done)} />
      <button
        type="button"
        onClick={() => open({ kind: "task", id: task.id })}
        className={cn("min-w-0 flex-1 truncate rounded-sm text-left underline-offset-4 hover:underline", closed && "text-muted-foreground line-through")}
      >
        {task.title}
      </button>
      <span className="flex shrink-0 items-center gap-2.5 text-meta text-muted-foreground">
        <PropertyValue by="due" task={task} workspace={workspace} today={today} />
      </span>
    </li>
  );
}
