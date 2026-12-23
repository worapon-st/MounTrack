import { cn } from "@/lib/cn";
import { formatFullDay, weekdayOf } from "@/lib/calendar";
import { shortDays } from "@/lib/recurrence";
import { formatSpent } from "./totals";

type DayBarsProps = {
  days: readonly string[];
  /** Seconds by day. */
  spent: ReadonlyMap<string, number>;
  today: string;
  /** The day that stands out. Pointing at another one, or going there with Tab, tells about it. */
  shown: string;
  onShow: (day: string | null) => void;
  onOpen?: (day: string) => void;
};

/** One bar a day, as high as the time tracked on it. */
export function DayBars({ days, spent, today, shown, onShow, onOpen }: DayBarsProps) {
  const most = Math.max(...days.map((day) => spent.get(day) ?? 0), 1);
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-2" onPointerLeave={() => onShow(null)}>
      {days.map((day) => {
        const seconds = spent.get(day) ?? 0;
        return (
          <button
            key={day}
            type="button"
            aria-label={`${formatFullDay(day)}, ${formatSpent(seconds)}`}
            onPointerEnter={() => onShow(day)}
            onFocus={() => onShow(day)}
            onBlur={() => onShow(null)}
            onClick={() => onOpen?.(day)}
            className="group/bar grid min-w-0 gap-2 rounded-md text-meta text-muted-foreground"
          >
            <span className="flex h-18.5 items-end">
              <span
                className={cn(
                  "w-full rounded-sm transition-colors duration-150",
                  day === shown ? "bg-foreground" : "bg-foreground/28 group-hover/bar:bg-foreground/45",
                )}
                // A day with a little time still shows, and one without has a thin line to stand on.
                style={{ height: seconds > 0 ? `max(3px, ${(seconds / most) * 100}%)` : "1px" }}
              />
            </span>
            <span className={cn("truncate", (day === shown || day === today) && "font-medium text-foreground")}>
              {shortDays[weekdayOf(day)]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
