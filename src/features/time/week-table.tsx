import type { Task } from "@/api";
import { useShown } from "@/components/ui/use-shown";
import { useShell } from "@/features/shell/shell-context";
import { TargetIcon } from "@/features/tabs/targets";
import { formatFullDay, weekdayOf } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { shortDays } from "@/lib/recurrence";
import { TrackedValue } from "./time-value";
import { formatSpent, sumBy, total, type Stretch } from "./totals";

type WeekTableProps = { all: Stretch[]; days: readonly string[]; today: string };

const cell = "h-11.5 px-2 text-right whitespace-nowrap tabular-nums";

/** Tasks down, days across. The task with the most time comes first. */
export function WeekTable({ all, days, today }: WeekTableProps) {
  const { workspace, open } = useShell();
  const byTask = [...sumBy(all, ({ taskId }) => taskId)]
    .sort((a, b) => b[1] - a[1])
    .map(([id, seconds]) => ({ task: workspace.task.get(id), seconds }))
    .filter((row): row is { task: Task; seconds: number } => row.task !== undefined);
  const { limit, more } = useShown(byTask.length, 50);
  const cells = sumBy(all, ({ taskId, day }) => `${taskId} ${day}`);
  const perDay = sumBy(all, ({ day }) => day);
  const part = (seconds: number | undefined) => (seconds ? formatSpent(seconds) : <span className="sr-only">None</span>);

  return (
    <section aria-label="Tasks">
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="border-b text-meta text-muted-foreground">
            <th scope="col" className="h-9 pr-2 text-left font-normal">
              Task
            </th>
            {days.map((day) => (
              <th
                key={day}
                scope="col"
                title={formatFullDay(day)}
                className={cn("w-17 px-2 text-right font-normal", day === today && "font-medium text-foreground")}
              >
                {shortDays[weekdayOf(day)]}
              </th>
            ))}
            <th scope="col" className="w-20 px-2 text-right font-normal">
              Week
            </th>
            <th scope="col" className="w-36 pl-2 text-right font-normal @max-4xl:hidden">
              In all
            </th>
          </tr>
        </thead>
        <tbody>
          {byTask.slice(0, limit).map(({ task, seconds }) => (
            <tr key={task.id} className="border-b">
              <th scope="row" className="h-11.5 pr-2 text-left font-normal">
                <button
                  type="button"
                  title={task.title}
                  onClick={() => open({ kind: "task", id: task.id })}
                  className="flex max-w-full items-center gap-2.5 rounded-sm underline-offset-4 hover:underline"
                >
                  <TargetIcon target={{ kind: "task", id: task.id }} workspace={workspace} />
                  <span className="truncate">{task.title}</span>
                </button>
              </th>
              {days.map((day) => (
                <td key={day} className={cn(cell, "text-muted-foreground")}>
                  {part(cells.get(`${task.id} ${day}`))}
                </td>
              ))}
              <td className={cn(cell, "font-medium")}>{formatSpent(seconds)}</td>
              <td className="h-11.5 pl-2 text-right text-muted-foreground @max-4xl:hidden">
                <TrackedValue task={task} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="h-11.5 text-left font-medium">
              All tasks
            </th>
            {days.map((day) => (
              <td key={day} className={cell}>
                {part(perDay.get(day))}
              </td>
            ))}
            <td className={cn(cell, "font-medium")}>{formatSpent(total(all))}</td>
            <td className="@max-4xl:hidden" />
          </tr>
        </tfoot>
      </table>
      {more && <div className="pt-3">{more}</div>}
    </section>
  );
}
