import { useDraggable } from "@dnd-kit/core";
import { memo } from "react";
import type { Task } from "@/api";
import { TaskSuggestions } from "@/features/agent/task-suggestions";
import { Popover } from "@/components/ui/popover";
import { isClosed, type Workspace } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { StatusOptions } from "@/features/tasks/options";
import { PropertyValue } from "@/features/tasks/property-value";
import { StatusMark } from "@/features/tasks/status-mark";
import { useTaskElement, type TaskView } from "@/features/tasks/use-task-view";
import { cn } from "@/lib/cn";

export type CardContentProps = {
  task: Task;
  workspace: Workspace;
  /** The properties under the title. */
  show: string[];
  today: string;
};

type CardProps = CardContentProps & {
  view: TaskView;
  /** It is in the air, so only its place is shown. */
  lifted: boolean;
  index: number;
  /** Its place in the column. Not a transform: dnd-kit would hold the card that far from the pointer. */
  top: number;
  measure: (node: HTMLElement | null) => void;
};

const box = "rounded-lg border bg-card text-card-foreground";

/** One task on the board. It renders on every key press, so all that costs time is in `CardContent`. */
export function Card({ view, lifted, index, top, measure, ...content }: CardProps) {
  const { id, title } = content.task;
  const element = useTaskElement<HTMLDivElement>(view, id);
  const { setNodeRef, listeners } = useDraggable({ id });
  const selected = view.selected.has(id);
  return (
    <li ref={setNodeRef} style={{ top }} className="absolute inset-x-0">
      <div ref={measure} data-index={index}>
        <div
          {...element}
          role="group"
          aria-label={selected ? `${title}, selected` : title}
          // React also passes on what happens in a menu that belongs to the card. That is no drag.
          onPointerDown={(event) => event.currentTarget.contains(event.target as Node) && listeners?.onPointerDown?.(event)}
          className={cn(
            box,
            "transition-colors duration-150 select-none hover:border-muted-foreground data-current:border-muted-foreground",
            "data-selected:border-foreground data-selected:bg-muted",
            lifted && "opacity-40",
          )}
        >
          <CardContent {...content} />
          <TaskSuggestions taskId={id} className="px-3 pb-2.5" />
        </div>
      </div>
    </li>
  );
}

const CardContent = memo(function CardContent({ task, workspace, show, today }: CardContentProps) {
  const { run } = useShell();
  const status = workspace.status.get(task.statusId);
  return (
    <div className="flex items-start gap-3 px-3 py-2.5">
      {status && (
        <Popover
          label="Status"
          trigger={
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Status: ${status.name}`}
              className="press -m-1 mt-[-0.1875rem] grid size-6 shrink-0 place-items-center rounded-sm hover:bg-accent"
            >
              <StatusMark status={status} step={workspace.step.get(status.id)} />
            </button>
          }
        >
          {(close) => (
            <StatusOptions
              workspace={workspace}
              statuses={workspace.statusesOf(task.listId)}
              value={status.id}
              onPick={(to) => {
                run({ kind: "editTasks", ids: [task.id], edits: [{ set: "status", to }] });
                close();
              }}
            />
          )}
        </Popover>
      )}
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-2">
        <p className={cn("font-medium wrap-anywhere", isClosed(workspace, task) && "text-muted-foreground line-through")}>{task.title}</p>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-meta text-muted-foreground empty:hidden">
          {show.map((by) => (
            <PropertyValue key={by} by={by} task={task} workspace={workspace} today={today} />
          ))}
        </div>
      </div>
    </div>
  );
});

/** The card under the pointer. Several cards show as one with their number. */
export function LiftedCard({ count, ...content }: CardContentProps & { count: number }) {
  return (
    <div className={cn(box, "relative cursor-grabbing shadow-float")}>
      <CardContent {...content} />
      {count > 1 && (
        <span className="absolute -top-2 -right-2 grid h-5.5 min-w-5.5 place-items-center rounded-full bg-primary px-1.5 text-meta font-medium text-primary-foreground tabular-nums">
          {count}
        </span>
      )}
    </div>
  );
}
