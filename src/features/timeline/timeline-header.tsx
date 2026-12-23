import { dayNumber } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { marks, type Stretch, type Zoom } from "./days";

type TimelineHeaderProps = {
  zoom: Zoom;
  /** The days to name: the ones in sight and some around them. */
  days: Stretch;
  first: number;
  day: number;
  side: number;
  today: string;
};

/** The days, weeks or months at the top. It stays there. */
export function TimelineHeader({ zoom, days, first, day, side, today }: TimelineHeaderProps) {
  return (
    <div role="row" aria-rowindex={1} className="sticky top-0 z-30 h-13 border-b bg-background">
      <span role="columnheader" style={{ width: side }} className="sticky left-0 z-10 block h-full bg-background">
        <span className="sr-only">Task</span>
      </span>
      <span role="columnheader" className="absolute inset-y-0 right-0" style={{ left: side }}>
        <span className="sr-only">Dates</span>
        {marks(zoom, days.from, days.to).map((mark) => (
          <span
            key={mark.day}
            aria-hidden
            style={{ left: (dayNumber(mark.day) - first) * day, width: mark.days * day }}
            className={cn(
              "absolute bottom-2 flex flex-col text-meta whitespace-nowrap text-muted-foreground tabular-nums",
              zoom === "day" ? "items-center" : "pl-1.5",
              mark.day === today && zoom === "day" && "font-semibold text-foreground",
            )}
          >
            {mark.above && <span>{mark.above}</span>}
            <span className={cn(zoom === "day" && mark.day !== today && "text-foreground")}>{mark.label}</span>
          </span>
        ))}
      </span>
    </div>
  );
}
