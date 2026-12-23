import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { SuggestedDay } from "@/features/agent/suggested-day";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";
import { formatFullDay, formatShortDay } from "@/lib/calendar";
import type { Span } from "./days";
import type { DayTasks } from "./use-calendar";

type DayCellProps = {
  of: DayTasks;
  span: Span;
  today: string;
  /** It belongs to the month before or after. */
  outside: boolean;
  dragging: boolean;
  onMore: () => void;
  onAdd: () => void;
  children: ReactNode;
};

/** One day. Tasks can be dropped on it, and a double-click makes one there. */
export function DayCell({ of: { day, tasks, moves, more }, span, today, outside, dragging, onMore, onAdd, children }: DayCellProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}` });
  const total = tasks.length + more;
  const number = Number(day.slice(8));
  return (
    <section
      ref={setNodeRef}
      data-day={day}
      aria-label={`${formatFullDay(day)}, ${total === 0 ? "no tasks" : total === 1 ? "1 task" : `${total} tasks`}`}
      aria-current={day === today ? "date" : undefined}
      onDoubleClick={(event) => {
        if (event.target instanceof Element && !event.target.closest("[data-task], button")) onAdd();
      }}
      className={cn(
        "group/day @container flex min-w-0 flex-col border-r border-b nth-[7n]:border-r-0 nth-last-[-n+7]:border-b-0",
        "outline-2 -outline-offset-2 outline-transparent",
        outside && "bg-muted",
        isOver && dragging && "bg-accent outline-foreground",
      )}
    >
      <div className="flex h-8 shrink-0 items-center justify-between pr-1 pl-1.5">
        <span
          className={cn(
            "grid h-5.5 min-w-5.5 place-items-center rounded-full px-1 whitespace-nowrap text-meta tabular-nums",
            outside && "text-muted-foreground",
            day === today && "bg-primary font-medium text-primary-foreground",
          )}
        >
          {number === 1 && day !== today ? formatShortDay(day) : number}
        </span>
        <IconButton
          icon={Plus}
          size="sm"
          tabIndex={-1}
          label={`Add a task on ${formatFullDay(day)}`}
          onClick={onAdd}
          className={cn("size-6 opacity-0 group-hover/day:opacity-100 focus-visible:opacity-100", dragging && "invisible")}
        />
      </div>
      <div className={cn("min-h-0 flex-1 px-1", span === "week" && "scroll-quiet overflow-y-auto pb-1.5")}>
        {tasks.length > 0 && <ul className={cn("grid grid-cols-1", span === "week" ? "gap-1.5" : "gap-0.5")}>{children}</ul>}
        {moves.length > 0 && (
          <ul aria-label="Suggested" className={cn("grid grid-cols-1", span === "week" ? "mt-1.5 gap-1.5" : "mt-0.5 gap-0.5")}>
            {moves.map((move) => (
              <SuggestedDay key={move.task.id} move={move} day={day} />
            ))}
          </ul>
        )}
        {more > 0 && (
          <button
            type="button"
            onClick={onMore}
            className="mt-0.5 h-5.5 w-full truncate rounded-sm px-1.5 text-left text-meta text-muted-foreground tabular-nums -outline-offset-2 hover:bg-accent hover:text-foreground"
          >
            {tasks.length > 0 ? `${more} more` : more === 1 ? "1 task" : `${more} tasks`}
          </button>
        )}
      </div>
    </section>
  );
}
