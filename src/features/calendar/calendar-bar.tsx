import { CalendarX2, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Segmented } from "@/components/ui/segmented";
import { formatMonth, formatRange } from "@/lib/calendar";
import type { Calendar } from "./use-calendar";

const spans = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
] as const;

/** Which month or week shows, and the ways to another one. */
export function CalendarBar({ calendar }: { calendar: Calendar }) {
  const { span, day, today, weeks, without, tray, change, turn } = calendar;
  const days = weeks.flat();
  const [first, last] = [days[0]?.day ?? day, days.at(-1)?.day ?? day];
  const total = without.tasks.length + without.more;
  const empty = days.every((one) => one.tasks.length === 0 && one.more === 0);
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-6 pb-3">
      <h2 aria-live="polite" className="min-w-38 text-section tabular-nums">
        {span === "month" ? formatMonth(day) : formatRange(first, last, today)}
      </h2>
      <div className="flex items-center gap-0.5">
        <IconButton icon={ChevronLeft} size="sm" label={`Previous ${span}`} keys={["PgUp"]} onClick={() => turn(-1)} />
        <IconButton icon={ChevronRight} size="sm" label={`Next ${span}`} keys={["PgDn"]} onClick={() => turn(1)} />
      </div>
      <Button size="sm" onClick={() => change({ day: null })}>
        Today
      </Button>
      {empty && <p className="min-w-0 truncate text-muted-foreground">Nothing is due here. Double-click a day to add a task.</p>}
      <div className="ml-auto flex items-center gap-2">
        <Button variant="ghost" size="sm" aria-pressed={tray} className="aria-pressed:bg-accent" onClick={() => change({ tray: !tray })}>
          <CalendarX2 /> No date <span className="font-normal text-muted-foreground tabular-nums">{total}</span>
        </Button>
        <Segmented label="Show" value={span} onValueChange={(next) => change({ span: next })} options={spans} />
      </div>
    </div>
  );
}
