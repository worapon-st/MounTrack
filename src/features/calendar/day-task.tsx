import { useDraggable } from "@dnd-kit/core";
import type { Task } from "@/api";
import { isClosed, type Workspace } from "@/features/data/workspace";
import { PropertyValue } from "@/features/tasks/property-value";
import { StatusMark } from "@/features/tasks/status-mark";
import { useTaskElement, type TaskView } from "@/features/tasks/use-task-view";
import { cn } from "@/lib/cn";
import { dayFor } from "./days";

type DayTaskProps = {
  task: Task;
  workspace: Workspace;
  view: TaskView;
  /** The properties under the title, where there is room. */
  show: string[];
  today: string;
  /** One line, for a month. */
  compact: boolean;
  /** It is in the air, so only its place is shown. */
  lifted: boolean;
};

const box = "flex gap-1.5 rounded-sm bg-accent px-1.5 text-meta";

/** A task on a day. */
export function DayTask({ task, workspace, view, show, today, compact, lifted }: DayTaskProps) {
  const { id, title, dueTime } = task;
  const element = useTaskElement<HTMLDivElement>(view, id);
  const { setNodeRef, listeners } = useDraggable({ id });
  const closed = isClosed(workspace, task);
  const late = !closed && (dayFor(task) ?? today) < today;
  const selected = view.selected.has(id);
  const rest = show.filter((by) => by !== "due" && !(compact && by !== "priority"));
  return (
    <li ref={setNodeRef} className="min-w-0">
      <div
        {...element}
        role="group"
        aria-label={selected ? `${title}, selected` : title}
        title={title}
        onPointerDown={(event) => event.currentTarget.contains(event.target as Node) && listeners?.onPointerDown?.(event)}
        className={cn(
          box,
          "border border-transparent transition-colors duration-150 -outline-offset-2 select-none hover:border-muted-foreground data-current:border-muted-foreground",
          "data-selected:border-foreground",
          compact ? "h-6 items-center" : "flex-wrap items-start gap-y-1 py-1.5",
          lifted && "opacity-40",
        )}
      >
        <Mark task={task} workspace={workspace} />
        <span
          className={cn(
            "min-w-0 flex-1",
            compact ? "truncate" : "line-clamp-3 wrap-anywhere",
            closed && "text-muted-foreground line-through",
            late && "text-destructive",
          )}
        >
          {late && <span className="sr-only">Late: </span>}
          {title}
        </span>
        {dueTime && <span className="shrink-0 text-muted-foreground tabular-nums">{dueTime}</span>}
        {compact ? (
          <span className="shrink-0 empty:hidden @max-[7.5rem]:hidden">
            {rest.map((by) => (
              <PropertyValue key={by} by={by} task={task} workspace={workspace} today={today} />
            ))}
          </span>
        ) : (
          <span className="flex min-w-0 basis-full flex-wrap items-center gap-x-2.5 gap-y-1 text-muted-foreground empty:hidden">
            {rest.map((by) => (
              <PropertyValue key={by} by={by} task={task} workspace={workspace} today={today} />
            ))}
          </span>
        )}
      </div>
    </li>
  );
}

function Mark({ task, workspace }: { task: Task; workspace: Workspace }) {
  const status = workspace.status.get(task.statusId);
  return status && <StatusMark status={status} step={workspace.step.get(status.id)} className="my-0.5 size-3.5" />;
}

/** The task under the pointer. Several show as one with their number. */
export function LiftedTask({ task, workspace, count }: { task: Task; workspace: Workspace; count: number }) {
  return (
    <div className={cn(box, "h-6 max-w-56 items-center cursor-grabbing shadow-float")}>
      <Mark task={task} workspace={workspace} />
      <span className="truncate">{task.title}</span>
      {count > 1 && <span className="shrink-0 font-medium tabular-nums">+{count - 1}</span>}
    </div>
  );
}
