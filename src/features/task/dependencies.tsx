import { Plus, X } from "lucide-react";
import type { Task } from "@/api";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { isClosed, type Workspace } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { PropertyValue } from "@/features/tasks/property-value";
import { StatusMark } from "@/features/tasks/status-mark";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import { Section } from "./section";

/** The tasks that come before this one, without those in Trash. */
const blockersOf = (workspace: Workspace, task: Task) => task.blockedBy.flatMap((id) => workspace.task.get(id) ?? []);

export const hasDependencies = (workspace: Workspace, task: Task) =>
  blockersOf(workspace, task).length > 0 || workspace.waiting.has(task.id);

/** What has to be done before this task, and what waits for it. */
export function Dependencies({ task }: { task: Task }) {
  const { workspace, run, setOverlay } = useShell();
  const blockers = blockersOf(workspace, task);
  const waiting = workspace.waiting.get(task.id) ?? [];
  const open = blockers.filter((blocker) => !isClosed(workspace, blocker)).length;
  const remove = (id: string, blocker: string) => run({ kind: "editTasks", ids: [id], edits: [{ set: "removeBlocker", to: blocker }] });
  const add = (property: "blockedBy" | "blocks") => (
    <Button variant="ghost" size="sm" className="mt-1" onClick={() => setOverlay({ kind: "pick", property, ids: [task.id] })}>
      <Plus /> Add a task
    </Button>
  );

  return (
    <>
      {blockers.length > 0 && (
        <Section title="Blocked by" note={open > 0 ? `${open} still open` : "nothing any more"}>
          <Others label="Blocked by" tasks={blockers} onRemove={(id) => remove(task.id, id)} />
          {add("blockedBy")}
        </Section>
      )}
      {waiting.length > 0 && (
        <Section title="Blocks" note={String(waiting.length)}>
          <Others label="Blocks" tasks={waiting} onRemove={(id) => remove(id, task.id)} />
          {add("blocks")}
        </Section>
      )}
    </>
  );
}

function Others({ label, tasks, onRemove }: { label: string; tasks: Task[]; onRemove: (id: string) => void }) {
  const { workspace, open } = useShell();
  const today = useToday();
  return (
    <ul aria-label={label}>
      {tasks.map((task) => {
        const status = workspace.status.get(task.statusId);
        return (
          <li
            key={task.id}
            className="group/item flex min-h-11 items-center gap-2.75 rounded-md px-2.25 py-1 transition-colors duration-150 hover:bg-muted"
          >
            {status && <StatusMark status={status} step={workspace.step.get(status.id)} />}
            <button
              type="button"
              onClick={() => open({ kind: "task", id: task.id })}
              className={cn(
                "min-h-8 min-w-0 flex-1 rounded-sm text-left wrap-anywhere underline-offset-4 hover:underline",
                isClosed(workspace, task) && "text-muted-foreground line-through hover:no-underline",
              )}
            >
              {task.title}
            </button>
            <span className="shrink-0 text-meta text-muted-foreground">
              <PropertyValue by="due" task={task} workspace={workspace} today={today} />
            </span>
            <IconButton
              icon={X}
              size="sm"
              label={`Remove ${task.title}`}
              className="opacity-0 group-focus-within/item:opacity-100 group-hover/item:opacity-100"
              onClick={() => onRemove(task.id)}
            />
          </li>
        );
      })}
    </ul>
  );
}
