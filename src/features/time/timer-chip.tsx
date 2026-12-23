import { Pause, Play } from "lucide-react";
import type { Task } from "@/api";
import { Tooltip } from "@/components/ui/tooltip";
import { useShell } from "@/features/shell/shell-context";
import { Chip } from "@/features/tasks/chip";
import { formatDuration } from "@/lib/duration";
import { formatSpent } from "./totals";
import { toggleTimer, useTracked } from "./use-timer";

/** Starts and stops the timer, and shows the time spent against the estimate. */
export function TimerChip({ task }: { task: Task }) {
  const shell = useShell();
  const { seconds, running } = useTracked(task);
  const nothing = seconds === 0 && !running;
  const label = running ? "Stop the timer" : "Start the timer";
  return (
    <Tooltip label={label} keys={["W"]}>
      <Chip label={label} empty={nothing} className="tabular-nums" onClick={() => toggleTimer(shell, task.id)}>
        {running ? <Pause aria-hidden /> : <Play aria-hidden />}
        {nothing ? "Start timer" : `${formatSpent(seconds)}${task.estimateMinutes ? ` of ${formatDuration(task.estimateMinutes)}` : ""}`}
      </Chip>
    </Tooltip>
  );
}
