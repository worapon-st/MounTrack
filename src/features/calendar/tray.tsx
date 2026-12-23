import { useDroppable } from "@dnd-kit/core";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { DayTasks } from "./use-calendar";

type TrayProps = { of: DayTasks; dragging: boolean; onMore: () => void; children: ReactNode };

/** The tasks without a date, to drag onto a day. Dropping one here takes its dates away. */
export function Tray({ of: { tasks, more }, dragging, onMore, children }: TrayProps) {
  const { setNodeRef, isOver } = useDroppable({ id: "day:" });
  return (
    <section
      ref={setNodeRef}
      data-day=""
      aria-label="No date"
      className={cn(
        "flex w-56 shrink-0 flex-col rounded-lg bg-muted outline-2 -outline-offset-2 outline-transparent @max-3xl:w-44",
        isOver && dragging && "outline-foreground",
      )}
    >
      <h3 className="shrink-0 px-3 pt-2.5 pb-2 text-ui font-medium">No date</h3>
      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {tasks.length === 0 ? (
          <p className="px-1 text-meta text-muted-foreground">Every task has a date. Drop one here to take its date away.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-1.5">{children}</ul>
        )}
        {more > 0 && (
          <Button variant="ghost" size="sm" className="mt-1.5 w-full" onClick={onMore}>
            {more} more
          </Button>
        )}
      </div>
    </section>
  );
}
