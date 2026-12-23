import { useSyncExternalStore } from "react";
import type { Task, TimeEntry } from "@/api";
import { toast } from "@/components/ui/toast";
import { useWorkspace, type Shell } from "@/features/shell/shell-context";
import { formatSpent, secondsOf } from "./totals";

// Looked at twice a second, so no second is ever skipped. It only draws when the second changes.
const tick = (notify: () => void) => {
  const timer = setInterval(notify, 500);
  return () => clearInterval(timer);
};
const still = () => () => undefined;

/** The time now in milliseconds, new every second while `running`. */
export function useNow(running: boolean): number {
  return useSyncExternalStore(running ? tick : still, () => (running ? Math.floor(Date.now() / 1000) * 1000 : 0));
}

/** How long a timer has run. */
export function useElapsed(timer: TimeEntry | null): number {
  const now = useNow(timer !== null);
  return timer ? secondsOf(timer, now) : 0;
}

/** Time spent on a task in seconds, with the timer when it runs on it. */
export function useTracked(task: Task): { seconds: number; running: boolean } {
  const { timer } = useWorkspace().structure;
  const running = timer?.taskId === task.id;
  const elapsed = useElapsed(running ? timer : null);
  return { seconds: task.trackedSeconds + elapsed, running };
}

type Needs = Pick<Shell, "workspace" | "run">;

/** Starts the timer on a task, or stops it when it runs there. Another timer stops by itself. */
export function toggleTimer(shell: Needs, taskId: string) {
  if (shell.workspace.structure.timer?.taskId === taskId) stopTimer(shell);
  else shell.run({ kind: "startTimer", taskId });
}

export function stopTimer({ workspace, run }: Needs) {
  const { timer } = workspace.structure;
  if (!timer) return;
  const spent = formatSpent(secondsOf(timer));
  run({ kind: "stopTimer" });
  toast({ message: `Tracked ${spent} on “${workspace.task.get(timer.taskId)?.title ?? ""}”.` });
}
