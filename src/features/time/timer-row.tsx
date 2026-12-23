import { Pause } from "lucide-react";
import type { TimeEntry } from "@/api";
import { Tooltip } from "@/components/ui/tooltip";
import { useShell } from "@/features/shell/shell-context";
import { cn } from "@/lib/cn";
import { formatClock } from "./totals";
import { stopTimer, useElapsed } from "./use-timer";

/** The timer that runs, at the bottom of the sidebar on every screen. */
export function TimerRow({ timer }: { timer: TimeEntry }) {
  const shell = useShell();
  const elapsed = useElapsed(timer);
  const title = shell.workspace.task.get(timer.taskId)?.title ?? "";
  const clock = formatClock(elapsed);
  const collapsed = shell.sidebarCollapsed;
  const button = "group/row rounded-md -outline-offset-2 transition-colors duration-150 hover:bg-foreground/5";
  return (
    <div role="group" aria-label="Timer" className={cn("flex w-full min-w-0", !collapsed && "h-8.5")}>
      <Tooltip label={collapsed ? `Stop the timer on ${title}` : "Stop the timer"} keys={collapsed ? undefined : ["W"]}>
        <button
          type="button"
          aria-label="Stop the timer"
          onClick={() => stopTimer(shell)}
          className={cn(
            button,
            "flex shrink-0 items-center tabular-nums",
            collapsed ? "h-13 w-full flex-col justify-center gap-1 text-meta" : "gap-2.75 pr-2 pl-3 font-medium",
          )}
        >
          <Pause aria-hidden className="size-4.5 shrink-0 stroke-[1.75] transition-[scale] duration-150 group-hover/row:scale-110" />
          <span>{clock}</span>
        </button>
      </Tooltip>
      {!collapsed && (
        <button
          type="button"
          title={title}
          onClick={() => shell.open({ kind: "task", id: timer.taskId })}
          className={cn(button, "min-w-0 flex-1 truncate px-2 text-left text-muted-foreground hover:text-foreground")}
        >
          {title}
        </button>
      )}
    </div>
  );
}
