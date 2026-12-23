import { Ellipsis } from "lucide-react";
import type { Task } from "@/api";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { isClosed } from "@/features/data/workspace";
import { deleteItems } from "@/features/places/delete-items";
import { useShell } from "@/features/shell/shell-context";
import { PropertyValue } from "@/features/tasks/property-value";
import { StatusMark } from "@/features/tasks/status-mark";
import { taskMenu } from "@/features/tasks/task-menu";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import { AddLine } from "./add-line";
import { Rows } from "./rows";
import { Section } from "./section";

const none: Task[] = [];

/** The steps of a task that are tasks themselves. One level deep. */
export function Subtasks({ task, autoFocus }: { task: Task; autoFocus: boolean }) {
  const { workspace, run, write } = useShell();
  const subtasks = workspace.subtasks.get(task.id) ?? none;
  const add = (title: string) =>
    write({ kind: "createTask", listId: task.listId, parentId: task.id, title, edits: [] }).then(
      () => undefined,
      (error: { message: string }) => error.message,
    );
  return (
    <Section title="Subtasks" done={subtasks.filter((subtask) => isClosed(workspace, subtask)).length} total={subtasks.length}>
      <Rows
        label="Subtasks"
        items={subtasks}
        onPlace={(id, after) => run({ kind: "editTasks", ids: [id], edits: [{ set: "after", to: after }] })}
      >
        {(subtask, moves) => <SubtaskRow subtask={subtask} moves={moves} />}
      </Rows>
      <AddLine label="Add a subtask" autoFocus={autoFocus} onAdd={add} />
    </Section>
  );
}

function SubtaskRow({ subtask, moves }: { subtask: Task; moves: MenuItem[] }) {
  const shell = useShell();
  const { workspace, run, open } = shell;
  const today = useToday();
  const status = workspace.status.get(subtask.statusId);
  const closed = isClosed(workspace, subtask);
  const openTab = () => open({ kind: "task", id: subtask.id });

  function tick(done: boolean) {
    // A list can do without a status for what is not started.
    const canStart = workspace.statusesOf(subtask.listId).some((other) => other.category === "notStarted");
    const to = done ? "done" : canStart ? "notStarted" : "active";
    run({ kind: "editTasks", ids: [subtask.id], edits: [{ set: "category", to }] });
  }

  return (
    <>
      {status?.category === "cancelled" ? (
        <StatusMark status={status} step={undefined} className="size-4.5" />
      ) : (
        <Checkbox hideLabel label={`Done: ${subtask.title}`} checked={closed} onCheckedChange={tick} />
      )}
      <button
        type="button"
        onClick={openTab}
        onKeyDown={(event) => {
          if (event.key === "F2") shell.setOverlay({ kind: "rename", item: { kind: "task", id: subtask.id } });
          else if (event.key === "Delete") deleteItems(shell, [{ kind: "task", id: subtask.id }]);
          else return;
          event.preventDefault();
        }}
        className={cn(
          "min-h-8 min-w-0 flex-1 rounded-sm text-left wrap-anywhere underline-offset-4 hover:underline",
          closed && "text-muted-foreground line-through hover:no-underline",
        )}
      >
        {subtask.title}
      </button>
      <span className="flex shrink-0 items-center gap-2.5 text-meta text-muted-foreground">
        {status?.category === "active" && <StatusMark status={status} step={workspace.step.get(status.id)} className="size-3.5" />}
        <PropertyValue by="due" task={subtask} workspace={workspace} today={today} />
        <PropertyValue by="priority" task={subtask} workspace={workspace} today={today} />
      </span>
      <Menu
        label={subtask.title}
        items={[...moves, "separator", ...taskMenu(shell, { ids: [subtask.id], openTab })]}
        trigger={
          <IconButton
            icon={Ellipsis}
            size="sm"
            label={`More for ${subtask.title}`}
            className="opacity-0 group-focus-within/item:opacity-100 group-hover/item:opacity-100 data-[state=open]:opacity-100"
          />
        }
      />
    </>
  );
}

