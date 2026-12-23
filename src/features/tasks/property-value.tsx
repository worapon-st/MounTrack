import { Gauge, Hash, Link, ListChecks, SquareCheck } from "lucide-react";
import type { ReactNode } from "react";
import type { Field, FieldValue, Task } from "@/api";
import { PriorityIcon } from "@/components/ui/priority-icon";
import { isClosed, progressOf, type Workspace } from "@/features/data/workspace";
import { TargetIcon } from "@/features/tabs/targets";
import { TimeLeft, TrackedValue } from "@/features/time/time-value";
import { dayOf, formatDue } from "@/lib/calendar";
import { formatDuration } from "@/lib/duration";
import { DueLabel } from "./due-label";
import { StatusMark } from "./status-mark";

type PropertyValueProps = {
  /** A name from `propertiesOf`. */
  by: string;
  task: Task;
  workspace: Workspace;
  today: string;
  /** How many tags there is room for. The rest are counted. */
  limit?: number;
};

const small = "size-3.5 shrink-0 stroke-[1.75]";

/** One property of a task, small, for a card or a row. Nothing when it is empty. */
export function PropertyValue({ by, task, workspace, today, limit = Infinity }: PropertyValueProps): ReactNode {
  switch (by) {
    case "priority":
      return task.priority === "none" ? null : <PriorityIcon priority={task.priority} className="size-3.5" />;
    case "due":
      if (!task.dueDate) return null;
      return <DueLabel date={task.dueDate} time={task.dueTime} today={today} closed={isClosed(workspace, task)} repeats={task.repeat !== null} />;
    case "start":
      return task.startDate && <span className="whitespace-nowrap">From {formatDue(task.startDate, today)}</span>;
    case "steps": {
      const { done, total } = progressOf(workspace, task);
      if (total === 0) return null;
      return (
        <Item icon={<ListChecks aria-hidden className={small} />}>
          <span className="sr-only">Steps: </span>
          {done} of {total}
        </Item>
      );
    }
    case "tags":
      return (
        <>
          {task.tags.slice(0, limit).map((id) => (
            <Item key={id} icon={<Hash aria-hidden className={small} />}>
              {workspace.tag.get(id)?.name}
            </Item>
          ))}
          {task.tags.length > limit && <span className="shrink-0 tabular-nums">+{task.tags.length - limit}</span>}
        </>
      );
    case "estimate":
      return (
        task.estimateMinutes && <Item icon={<Gauge aria-hidden className={small} />}>{formatDuration(task.estimateMinutes)}</Item>
      );
    case "tracked":
      return <TrackedValue task={task} />;
    case "left":
      return <TimeLeft task={task} />;
    case "list":
      return (
        <Item icon={<TargetIcon target={{ kind: "list", id: task.listId }} workspace={workspace} className={small} />}>
          {workspace.list.get(task.listId)?.name}
        </Item>
      );
    case "status": {
      const status = workspace.status.get(task.statusId);
      return status && <Item icon={<StatusMark status={status} step={workspace.step.get(status.id)} className="size-3.5" />}>{status.name}</Item>;
    }
    case "created":
    case "updated":
      return (
        <span className="whitespace-nowrap">
          {by === "created" ? "Created" : "Changed"} {formatDue(dayOf(by === "created" ? task.createdAt : task.updatedAt), today)}
        </span>
      );
    default: {
      const field = workspace.field.get(by.replace("field:", ""));
      const value = field && task.fields[field.id];
      return field && value !== undefined ? <FieldText field={field} value={value} today={today} /> : null;
    }
  }
}

function Item({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
      {icon}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** The value of a custom field as short text. Its name is in the tooltip, because the value alone may not say. */
function FieldText({ field, value, today }: { field: Field; value: FieldValue; today: string }): ReactNode {
  const text = fieldText(field, value, today);
  if (field.type === "checkbox") {
    return value === true ? <Item icon={<SquareCheck aria-hidden className={small} />}>{field.name}</Item> : null;
  }
  if (field.type === "url") return <Item icon={<Link aria-hidden className={small} />}>{text}</Item>;
  return (
    <span title={field.name} className="max-w-full truncate">
      <span className="sr-only">{field.name}: </span>
      {text}
    </span>
  );
}

const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 10 });

export function fieldText(field: Field, value: FieldValue, today: string): string {
  if (Array.isArray(value)) {
    return field.options
      .filter((option) => value.includes(option.id))
      .map((option) => option.name)
      .join(", ");
  }
  if (typeof value === "number") return number.format(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (field.type === "date") return formatDue(value, today);
  if (field.type === "url") return value.replace(/^https?:\/\/(www\.)?|\/$/g, "");
  return value;
}
