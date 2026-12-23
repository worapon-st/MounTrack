import { Clock } from "lucide-react";
import type { Task } from "@/api";
import { formatDuration } from "@/lib/duration";
import { formatSpent } from "./totals";
import { useTracked } from "./use-timer";

const row = "inline-flex max-w-full min-w-0 items-center gap-1.5 whitespace-nowrap tabular-nums";
const icon = "size-3.5 shrink-0 stroke-[1.75]";

/** 2h 12m of 4h, small, for a card or a row. Nothing before the first minute. */
export function TrackedValue({ task }: { task: Task }) {
  const { seconds } = useTracked(task);
  if (seconds === 0) return null;
  return (
    <span className={row}>
      <Clock aria-hidden className={icon} />
      <span className="truncate">
        <span className="sr-only">Time tracked: </span>
        {formatSpent(seconds)}
        {task.estimateMinutes ? ` of ${formatDuration(task.estimateMinutes)}` : ""}
      </span>
    </span>
  );
}

/** 1h 48m left, for planning a day. */
export function TimeLeft({ task }: { task: Task }) {
  const { seconds } = useTracked(task);
  if (!task.estimateMinutes) return null;
  const left = task.estimateMinutes * 60 - seconds;
  return (
    <span className={row}>
      <Clock aria-hidden className={icon} />
      <span className="truncate">{left >= 0 ? `${formatSpent(left)} left` : `${formatSpent(-left)} over`}</span>
    </span>
  );
}
