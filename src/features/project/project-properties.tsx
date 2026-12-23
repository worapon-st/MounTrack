import { CalendarRange, Hash, Plus } from "lucide-react";
import { useState } from "react";
import type { Project } from "@/api";
import { DatePicker } from "@/components/ui/date-picker";
import { PriorityIcon } from "@/components/ui/priority-icon";
import { Segmented } from "@/components/ui/segmented";
import { toast } from "@/components/ui/toast";
import type { Scope } from "@/features/data/workspace";
import { useWorkspace } from "@/features/shell/shell-context";
import { ChipPicker } from "@/features/tasks/chip";
import { categoryNames, priorityNames } from "@/features/tasks/names";
import { CategoryOptions, PriorityOptions, TagOptions } from "@/features/tasks/options";
import { CategoryMark } from "@/features/tasks/status-mark";
import { formatDue, formatRange } from "@/lib/calendar";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/cn";
import { PropertyRow, quietChip } from "./property-row";
import { useEditProject } from "./use-edit-project";

type ProjectPropertiesProps = { scope: Scope; project: Project };

/** Status, priority, dates and tags of a project. What is empty offers to add it. */
export function ProjectProperties({ scope, project }: ProjectPropertiesProps) {
  const workspace = useWorkspace();
  const today = useToday();
  const send = useEditProject(scope);
  const edit = (...edits: Parameters<typeof send>) =>
    void send(...edits).then((reason) => reason !== undefined && toast({ message: reason, tone: "error" }));
  const { status, priority, startDate, dueDate, tags } = project;
  const late = dueDate !== null && dueDate < today && status !== "done" && status !== "cancelled";

  return (
    <PropertyRow label="Properties">
      <ChipPicker
        label="Status"
        empty={!status}
        className={quietChip}
        picker={(close) => (
          <CategoryOptions
            value={status}
            onPick={(category) => (edit({ set: "status", to: category }), close())}
            onNone={() => (edit({ set: "status", to: null }), close())}
          />
        )}
      >
        {status ? <CategoryMark category={status} /> : <Plus aria-hidden />}
        {status ? categoryNames[status] : "Add status"}
      </ChipPicker>
      <ChipPicker
        label="Priority"
        empty={priority === "none"}
        className={cn(quietChip, priority === "urgent" && "text-destructive")}
        picker={(close) => <PriorityOptions value={priority} onPick={(to) => (edit({ set: "priority", to }), close())} />}
      >
        {priority === "none" ? <Plus aria-hidden /> : <PriorityIcon priority={priority} />}
        {priority === "none" ? "Add priority" : priorityNames[priority]}
      </ChipPicker>
      <ChipPicker
        label="Dates"
        empty={!startDate && !dueDate}
        className={cn(quietChip, "tabular-nums", late && "text-destructive")}
        picker={<DateRange start={startDate} due={dueDate} onChange={(set, to) => edit({ set, to })} />}
      >
        {startDate || dueDate ? <CalendarRange aria-hidden /> : <Plus aria-hidden />}
        {late && <span className="sr-only">Late: </span>}
        {rangeText(startDate, dueDate, today)}
      </ChipPicker>
      <ChipPicker
        label="Tags"
        empty={tags.length === 0}
        className={quietChip}
        picker={
          <TagOptions
            workspace={workspace}
            value={tags}
            onAdd={(to) => edit({ set: "addTag", to })}
            onRemove={(to) => edit({ set: "removeTag", to })}
          />
        }
      >
        {tags.length === 0 ? (
          <>
            <Plus aria-hidden /> Add tags
          </>
        ) : (
          <span className="flex min-w-0 flex-wrap gap-x-5 gap-y-1">
            {tags.map((id) => (
              <span key={id} className="inline-flex max-w-full items-center gap-2">
                <Hash aria-hidden />
                <span className="truncate">{workspace.tag.get(id)?.name}</span>
              </span>
            ))}
          </span>
        )}
      </ChipPicker>
    </PropertyRow>
  );
}

function rangeText(start: string | null, due: string | null, today: string): string {
  if (start && due) return formatRange(start, due, today);
  if (due) return `Due ${formatDue(due, today)}`;
  return start ? `From ${formatDue(start, today)}` : "Add dates";
}

type DateRangeProps = { start: string | null; due: string | null; onChange: (set: "start" | "due", to: string | null) => void };

function DateRange({ start, due, onChange }: DateRangeProps) {
  const [side, setSide] = useState<"start" | "due">(start && !due ? "due" : "start");
  return (
    <div className="grid justify-items-start">
      <div className="px-3 pt-3">
        <Segmented
          label="Which date"
          value={side}
          onValueChange={setSide}
          options={[
            { value: "start", label: "Start" },
            { value: "due", label: "Due" },
          ]}
        />
      </div>
      <DatePicker
        key={side}
        label={side === "start" ? "Start date" : "Due date"}
        value={side === "start" ? start : due}
        onChange={(day) => {
          onChange(side, day);
          if (side === "start" && day && !due) setSide("due");
        }}
      />
    </div>
  );
}
