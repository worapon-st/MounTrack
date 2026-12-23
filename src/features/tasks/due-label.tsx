import { CalendarDays, Repeat } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDue } from "@/lib/calendar";

type DueLabelProps = {
  date: string;
  time?: string | null;
  today: string;
  /** A finished task is never late. */
  closed: boolean;
  icon?: boolean;
  /** It comes back after it is done. */
  repeats?: boolean;
  className?: string;
};

/** Today, Fri 25 Dec, or in red with “Late” for screen readers once it has passed. */
export function DueLabel({ date, time, today, closed, icon = true, repeats = false, className }: DueLabelProps) {
  const late = !closed && date < today;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums", late && "text-destructive", className)}>
      {icon && <CalendarDays aria-hidden className="size-3.5 shrink-0 stroke-[1.75]" />}
      {late && <span className="sr-only">Late: </span>}
      {formatDue(date, today)}
      {time && ` ${time}`}
      {repeats && (
        <>
          <Repeat aria-hidden className="size-3 shrink-0 stroke-2" />
          <span className="sr-only">, repeats</span>
        </>
      )}
    </span>
  );
}
