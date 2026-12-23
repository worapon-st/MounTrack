import { useLayoutEffect, useRef, type ReactNode } from "react";
import { shortDays } from "@/lib/recurrence";
import { cn } from "@/lib/cn";
import type { Span } from "./days";
import type { DayTasks } from "./use-calendar";

/** The number of a day, and each task under it. */
const HEAD = 32;
const LINE = 26;

type MonthGridProps = {
  weeks: DayTasks[][];
  span: Span;
  /** How many tasks fit in one day of a month. */
  onRoom: (room: number) => void;
  cell: (of: DayTasks) => ReactNode;
};

/** The days in rows of seven, as high as there is room. */
export function MonthGrid({ weeks, span, onRoom, cell }: MonthGridProps) {
  const grid = useRef<HTMLDivElement>(null);
  const rows = weeks.length;
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element || span !== "month") return;
    const measure = () => onRoom(Math.max(0, Math.floor((element.clientHeight / rows - HEAD) / LINE)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
    // `onRoom` sets a state, so it is always the same.
  }, [rows, span, onRoom]);

  return (
    <div className="scroll-quiet min-w-0 flex-1 overflow-x-auto">
      <div className="flex h-full min-w-140 flex-col">
        <div aria-hidden className="grid shrink-0 grid-cols-7 pb-1.5 text-meta text-muted-foreground">
          {shortDays.map((name) => (
            <span key={name} className="px-2.5">
              {name}
            </span>
          ))}
        </div>
        <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto rounded-lg border">
          <div
            ref={grid}
            data-calendar
            className={cn("grid h-full grid-cols-7", span === "month" ? "min-h-120" : "min-h-60")}
            style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
          >
            {weeks.flat().map(cell)}
          </div>
        </div>
      </div>
    </div>
  );
}
