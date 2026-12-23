import type { KeyboardEvent } from "react";
import type { ProgressDay } from "@/api";
import { addDays, dayNumber, formatRange, formatShortDay } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { pathOf, type Point } from "./progress";

type ChartProps = {
  /** Up to today. */
  past: readonly ProgressDay[];
  forecast: readonly Point[];
  from: string;
  to: string;
  today: string;
  /** The day that is pointed at, or that the arrow keys went to. */
  shown: string;
  /** What there is to say about that day. */
  says: string;
  onShow: (day: string | null) => void;
};

const line = "fill-none stroke-2 [stroke-linejoin:round] [vector-effect:non-scaling-stroke]";

/** Scope, started and completed over time, and where the due dates lead. */
export function Chart({ past, forecast, from, to, today, shown, says, onShow }: ChartProps) {
  const now = past.at(-1);
  const most = Math.max(1, ...past.map(({ scope }) => scope)) * 1.12;
  const days = dayNumber(to) - dayNumber(from);
  const left = (day: string) => `${((dayNumber(day) - dayNumber(from)) / days) * 100}%`;
  const path = (points: readonly Point[]) => pathOf(points, from, to, most);
  const of = (key: "scope" | "started" | "completed") => past.map((day) => ({ day: day.day, value: day[key] }));
  const completed = path(of("completed"));
  const middle = (dayNumber(today) - dayNumber(from)) / days;

  function onKeyDown(event: KeyboardEvent) {
    const next = { ArrowLeft: addDays(shown, -1), ArrowRight: addDays(shown, 1), Home: from, End: to }[event.key];
    if (!next || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    onShow(next < from ? from : next > to ? to : next);
  }

  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={`Progress, ${formatRange(from, to, today)}`}
        aria-valuemin={0}
        aria-valuemax={days}
        aria-valuenow={dayNumber(shown) - dayNumber(from)}
        aria-valuetext={says}
        onKeyDown={onKeyDown}
        onBlur={() => onShow(null)}
        onPointerLeave={() => onShow(null)}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const part = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
          onShow(addDays(from, Math.round(part * days)));
        }}
        className="relative h-42.5 rounded-sm border-b"
      >
        <span aria-hidden className="absolute inset-y-0 right-0 rounded-tr-sm bg-muted" style={{ left: left(today) }} />
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={`${completed}V100H0Z`} className="fill-done/16" />
          <path d={path([...of("scope"), { day: to, value: now?.scope ?? 0 }])} className={cn(line, "stroke-muted-foreground")} />
          <path d={path(of("started"))} className={cn(line, "stroke-progress")} />
          <path d={completed} className={cn(line, "stroke-done")} />
          {forecast.length > 0 && (
            <path
              data-forecast
              d={path([{ day: today, value: now?.completed ?? 0 }, ...forecast])}
              className={cn(line, "stroke-done [stroke-dasharray:0.1_4.5] [stroke-linecap:round]")}
            />
          )}
        </svg>
        <span aria-hidden className="absolute inset-y-0 w-px bg-foreground" style={{ left: left(today) }} />
        {shown !== today && <span aria-hidden className="absolute inset-y-0 w-px bg-muted-foreground" style={{ left: left(shown) }} />}
      </div>
      <div aria-hidden className="relative h-6 pt-1.5 text-meta whitespace-nowrap text-muted-foreground tabular-nums">
        {middle > 0.24 && <span className="absolute left-0">{formatShortDay(from)}</span>}
        <span
          className={cn("absolute text-foreground", middle > 0.92 ? "-translate-x-full" : middle > 0.08 && "-translate-x-1/2")}
          style={{ left: left(today) }}
        >
          Today
        </span>
        {middle < 0.76 && <span className="absolute right-0">{formatShortDay(to)}</span>}
      </div>
    </div>
  );
}
