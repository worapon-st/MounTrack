import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState, type PointerEvent, type ReactNode } from "react";
import type { Task } from "@/api";
import { IconButton } from "@/components/ui/icon-button";
import { isClosed, type Workspace } from "@/features/data/workspace";
import { StatusMark } from "@/features/tasks/status-mark";
import { useTaskElement, type TaskView } from "@/features/tasks/use-task-view";
import { dayNumber } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { Bar } from "./bar";
import type { Stretch } from "./days";
import type { Drag, Start } from "./use-bar-drag";

type TimelineRowProps = {
  task: Task;
  /** The days it would have, when that is suggested. */
  suggested: ReactNode;
  /** Where its bar is now, also while it is dragged. */
  at: Stretch | null;
  workspace: Workspace;
  view: TaskView;
  show: string[];
  today: string;
  rowIndex: number;
  first: number;
  day: number;
  side: number;
  /** The days in sight, counted from the first. */
  seen: { from: number; to: number };
  drag: Drag | null;
  onGrab: (event: PointerEvent, start: Start) => void;
  onFind: () => void;
};

/** One task: its name, and a bar on the days it takes. */
export function TimelineRow({
  task,
  suggested,
  at,
  workspace,
  view,
  show,
  today,
  rowIndex,
  first,
  day,
  side,
  seen,
  drag,
  onGrab,
  onFind,
}: TimelineRowProps) {
  const { id, title } = task;
  const element = useTaskElement<HTMLDivElement>(view, id);
  const status = workspace.status.get(task.statusId);
  const closed = isClosed(workspace, task);
  const selected = view.selected.has(id);
  const from = at ? dayNumber(at.from) - first : 0;
  const to = at ? dayNumber(at.to) - first : 0;
  const away = !at || drag ? null : to < seen.from ? "earlier" : from > seen.to ? "later" : null;
  const target = drag?.kind === "link" && drag.over === id;
  return (
    <div
      {...element}
      role="row"
      aria-rowindex={rowIndex}
      aria-selected={selected}
      className="group/row relative flex h-11.5 cursor-default border-b outline-none select-none"
    >
      <span
        role="gridcell"
        style={{ width: side }}
        className={cn(
          // It covers the line below its row too, or the ends of bars would show there.
          "sticky left-0 z-20 -mb-px flex shrink-0 items-center gap-2.5 border-b bg-background pr-3 pl-1 outline-ring transition-colors duration-150 -outline-offset-2 group-hover/row:bg-muted group-focus-visible/row:outline-2",
          view.panel === id && "bg-muted",
          (selected || target) && "bg-accent group-hover/row:bg-accent",
        )}
      >
        {status && <StatusMark status={status} step={workspace.step.get(status.id)} />}
        <span title={title} className={cn("truncate", closed && "text-muted-foreground")}>
          {title}
        </span>
      </span>
      {away && (
        <span
          role="gridcell"
          style={{ left: side + 4 }}
          className={cn("sticky z-10 self-center rounded-md bg-background", away === "later" && "right-1 ml-auto")}
        >
          <IconButton
            icon={away === "earlier" ? ChevronLeft : ChevronRight}
            size="sm"
            tabIndex={-1}
            label={`${away === "earlier" ? "Earlier" : "Later"}: show the dates of ${title}`}
            onClick={onFind}
          />
        </span>
      )}
      {at ? (
        <Bar
          task={task}
          at={at}
          left={side + from * day}
          width={(to - from + 1) * day}
          workspace={workspace}
          show={show}
          today={today}
          closed={closed}
          target={target}
          drag={drag && (drag.id === id || (drag.kind === "bar" && drag.ids.includes(id))) ? drag : null}
          flips={to > seen.to - 200 / day}
          ids={() => view.together(id)}
          onGrab={onGrab}
        />
      ) : (
        <NoDates id={id} day={day} side={side} onGrab={onGrab} />
      )}
      {suggested}
    </div>
  );
}

/** An empty row. A click on a day gives the task that date, and dragging several. */
function NoDates({ id, day, side, onGrab }: Pick<TimelineRowProps, "day" | "side" | "onGrab"> & { id: string }) {
  const [hover, setHover] = useState<number | null>(null);
  return (
    <span
      role="gridcell"
      aria-label="No dates"
      style={{ left: side }}
      className="absolute inset-y-0 right-0 cursor-cell"
      onPointerMove={(event) => setHover(Math.floor((event.clientX - event.currentTarget.getBoundingClientRect().left) / day))}
      onPointerLeave={() => setHover(null)}
      onPointerDown={(event) => onGrab(event, { id, kind: "draw" })}
    >
      {hover !== null && (
        <span
          aria-hidden
          style={{ left: hover * day, width: Math.max(day, 18) }}
          className="absolute top-2.25 grid h-7 place-items-center rounded-sm bg-accent text-muted-foreground"
        >
          <Plus className="size-3.5 stroke-[1.75]" />
        </span>
      )}
    </span>
  );
}
