import type { PointerEvent } from "react";
import type { Task } from "@/api";
import type { Workspace } from "@/features/data/workspace";
import { PropertyValue } from "@/features/tasks/property-value";
import { formatDue, formatRange } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { formatDuration } from "@/lib/duration";
import { dragged, type Grip, type Stretch } from "./days";
import type { Drag, Start } from "./use-bar-drag";

type BarProps = {
  task: Task;
  at: Stretch;
  left: number;
  width: number;
  workspace: Workspace;
  show: string[];
  today: string;
  closed: boolean;
  /** A line would end here. */
  target: boolean;
  drag: Drag | null;
  /** The dates show on the other side, because there is no room on the right. */
  flips: boolean;
  ids: () => string[];
  onGrab: (event: PointerEvent, start: Start) => void;
};

/** The days of one task. It moves by its middle and gets longer or shorter by its ends. */
export function Bar({ task, at, left, width, workspace, show, today, closed, target, drag, flips, ids, onGrab }: BarProps) {
  const { id } = task;
  const late = !closed && at.to < today;
  const days = at.from === at.to ? formatDue(at.from, today) : formatRange(at.from, at.to, today);
  const grab = (grip: Grip) => (event: PointerEvent) => onGrab(event, { id, kind: "bar", grip, ids: grip === "move" ? ids() : [id] });
  return (
    <span
      role="gridcell"
      aria-label={late ? `${days}, late` : days}
      className="group/bar absolute top-2.25 z-10 h-7"
      style={{ left, width }}
    >
      <span
        data-bar
        title={days}
        onPointerDown={grab("move")}
        className={cn(
          "flex h-full cursor-grab touch-none items-center gap-2 overflow-hidden rounded-sm bg-foreground text-meta whitespace-nowrap text-background transition-opacity duration-150 group-hover/bar:opacity-90",
          width >= 36 && "px-2.25",
          late && "bg-destructive",
          closed && "bg-muted-foreground/45 text-foreground",
          drag?.kind === "bar" && "cursor-grabbing",
          target && "ring-2 ring-ring ring-offset-2 ring-offset-background",
        )}
      >
        {!closed && width >= 36 && (
          <span aria-hidden className="flex items-center gap-2 **:text-inherit!">
            {show.map((by) =>
              by === "due" || by === "start" ? null : by === "estimate" ? (
                task.estimateMinutes && <span key={by}>{formatDuration(task.estimateMinutes)}</span>
              ) : (
                <PropertyValue key={by} by={by} task={task} workspace={workspace} today={today} />
              ),
            )}
          </span>
        )}
      </span>
      {(["from", "to"] as const).map((grip) => (
        <span
          key={grip}
          data-grip={grip}
          aria-hidden
          onPointerDown={grab(grip)}
          className={cn(
            "absolute inset-y-0 w-2.5 cursor-ew-resize touch-none after:absolute after:inset-y-2 after:w-0.5 after:rounded-full after:bg-background after:opacity-0 group-hover/bar:after:opacity-70",
            // A short bar still has a middle to hold.
            grip === "from" ? "after:right-1" : "after:left-1",
            grip === "from" ? (width >= 36 ? "left-0" : "-left-2") : width >= 36 ? "right-0" : "-right-2",
          )}
        />
      ))}
      <span
        data-link
        title="Drag to a task that has to wait for this one"
        onPointerDown={(event) => onGrab(event, { id, kind: "link" })}
        className={cn(
          "absolute inset-y-0 left-full grid w-6 cursor-crosshair touch-none place-items-center opacity-0 group-hover/bar:opacity-100",
          drag?.kind === "link" && "opacity-100",
        )}
      >
        <span className="size-2.5 rounded-full border-2 border-muted-foreground bg-background" />
      </span>
      {drag && drag.kind !== "link" && (
        <span
          className={cn(
            "pointer-events-none absolute inset-y-0 z-10 flex items-center rounded-md border bg-popover px-2 text-meta whitespace-nowrap text-popover-foreground tabular-nums shadow-float",
            flips ? "right-full mr-2" : "left-full ml-2",
          )}
        >
          {days}
        </span>
      )}
    </span>
  );
}

/** Where a task is during a drag, or where it was. */
export function during(drag: Drag | null, id: string, at: Stretch | null, dayAt: (index: number) => string): Stretch | null {
  if (drag?.kind === "bar" && at && drag.ids.includes(id)) return dragged(at, drag.grip, drag.days);
  if (drag?.kind === "draw" && drag.id === id) return { from: dayAt(drag.from), to: dayAt(drag.to) };
  return at;
}
