import { CalendarDays, CalendarPlus, Gauge, Hash, Repeat } from "lucide-react";
import type { ReactNode } from "react";
import type { Task } from "@/api";
import { PriorityIcon } from "@/components/ui/priority-icon";
import { isClosed } from "@/features/data/workspace";
import { useWorkspace, type Property } from "@/features/shell/shell-context";
import { TargetIcon } from "@/features/tabs/targets";
import { ChipPicker } from "@/features/tasks/chip";
import { DueLabel } from "@/features/tasks/due-label";
import { priorityNames } from "@/features/tasks/names";
import { PropertyPicker } from "@/features/tasks/property-picker";
import { StatusMark } from "@/features/tasks/status-mark";
import { TimerChip } from "@/features/time/timer-chip";
import { formatDue } from "@/lib/calendar";
import { formatDuration } from "@/lib/duration";
import { describeRule } from "@/lib/recurrence";
import { useToday } from "@/lib/use-today";

/** The properties of a task. The ones it does not have are quieter. */
export function TaskChips({ task }: { task: Task }) {
  const workspace = useWorkspace();
  const today = useToday();
  const status = workspace.status.get(task.statusId);
  const chip = (property: Property, label: string, empty: boolean, children: ReactNode, className?: string) => (
    <ChipPicker
      key={property}
      label={label}
      empty={empty}
      className={className}
      picker={(close) => <PropertyPicker property={property} ids={[task.id]} onDone={close} />}
    >
      {children}
    </ChipPicker>
  );

  return (
    <div role="group" aria-label="Properties" className="flex flex-wrap gap-1.5">
      {status &&
        chip(
          "status",
          "Status",
          false,
          <>
            <StatusMark status={status} step={workspace.step.get(status.id)} />
            <span className="truncate">{status.name}</span>
          </>,
        )}
      {chip(
        "priority",
        "Priority",
        task.priority === "none",
        <>
          <PriorityIcon priority={task.priority} />
          {task.priority === "none" ? "Priority" : priorityNames[task.priority]}
        </>,
        task.priority === "urgent" ? "text-destructive" : undefined,
      )}
      {chip(
        "due",
        "Due date",
        task.dueDate === null,
        task.dueDate ? (
          <DueLabel date={task.dueDate} time={task.dueTime} today={today} closed={isClosed(workspace, task)} className="gap-2" />
        ) : (
          <>
            <CalendarDays aria-hidden /> Due date
          </>
        ),
      )}
      {/* A subtask comes back with its task. */}
      {task.parentId === null &&
        chip(
          "repeat",
          "Repeat",
          task.repeat === null,
          <>
            <Repeat aria-hidden /> <span className="truncate">{task.repeat ? describeRule(task.repeat.rule) : "Repeat"}</span>
          </>,
        )}
      {chip(
        "estimate",
        "Time estimate",
        task.estimateMinutes === null,
        <>
          <Gauge aria-hidden /> {task.estimateMinutes ? formatDuration(task.estimateMinutes) : "Estimate"}
        </>,
      )}
      {chip(
        "tags",
        "Tags",
        task.tags.length === 0,
        task.tags.length === 0 ? (
          <>
            <Hash aria-hidden /> Tags
          </>
        ) : (
          <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
            {task.tags.map((id) => (
              <span key={id} className="inline-flex max-w-full items-center gap-2">
                <Hash aria-hidden />
                <span className="truncate">{workspace.tag.get(id)?.name}</span>
              </span>
            ))}
          </span>
        ),
      )}
      <TimerChip task={task} />
      {chip(
        "start",
        "Start date",
        task.startDate === null,
        <>
          <CalendarPlus aria-hidden /> {task.startDate ? `From ${formatDue(task.startDate, today)}` : "Start date"}
        </>,
      )}
      {/* A subtask is always in the list of its task. */}
      {task.parentId === null &&
        chip(
          "list",
          "List",
          true,
          <>
            <TargetIcon target={{ kind: "list", id: task.listId }} workspace={workspace} />
            <span className="truncate">{workspace.list.get(task.listId)?.name}</span>
          </>,
        )}
    </div>
  );
}
