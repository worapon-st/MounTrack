import { Hash, Minus } from "lucide-react";
import { useState } from "react";
import type { Priority, Status, StatusCategory } from "@/api";
import { OptionList } from "@/components/ui/option-list";
import { PriorityIcon } from "@/components/ui/priority-icon";
import type { Workspace } from "@/features/data/workspace";
import { listIcon } from "@/features/tabs/targets";
import { formatDuration, parseDuration } from "@/lib/duration";
import { categories, categoryNames, priorities, priorityNames } from "./names";
import { CategoryMark, StatusMark } from "./status-mark";

/** The choices for each property. They go inside a Popover or a Dialog. */

type StatusOptionsProps = { workspace: Workspace; statuses: Status[]; value: string | null; onPick: (id: string) => void };

export function StatusOptions({ workspace, statuses, value, onPick }: StatusOptionsProps) {
  return (
    <OptionList
      label="Status"
      placeholder="Set status"
      options={statuses.map((status) => ({
        value: status.id,
        label: status.name,
        icon: <StatusMark status={status} step={workspace.step.get(status.id)} />,
      }))}
      selected={value ? [value] : []}
      onSelect={onPick}
    />
  );
}

type CategoryOptionsProps = {
  value: StatusCategory | null;
  onPick: (category: StatusCategory) => void;
  /** Where a status is not needed. */
  onNone?: () => void;
};

/** For tasks whose lists use different statuses, and for a whole project. */
export function CategoryOptions({ value, onPick, onNone }: CategoryOptionsProps) {
  return (
    <OptionList
      label="Status"
      placeholder="Set status"
      options={[
        ...categories.map((category) => ({
          value: category as StatusCategory | "none",
          label: categoryNames[category],
          icon: <CategoryMark category={category} />,
        })),
        ...(onNone ? [{ value: "none" as const, label: "No status", icon: <Minus aria-hidden className="text-muted-foreground" /> }] : []),
      ]}
      selected={value ? [value] : onNone ? ["none"] : []}
      onSelect={(picked) => (picked === "none" ? onNone?.() : onPick(picked))}
    />
  );
}

export function PriorityOptions({ value, onPick }: { value: Priority | null; onPick: (priority: Priority) => void }) {
  return (
    <OptionList
      label="Priority"
      placeholder="Set priority"
      options={priorities.map((priority) => ({
        value: priority,
        label: priorityNames[priority],
        icon: <PriorityIcon priority={priority} />,
      }))}
      selected={value ? [value] : []}
      onSelect={onPick}
    />
  );
}

type TagOptionsProps = {
  workspace: Workspace;
  /** Tag ids that are on. */
  value: readonly string[];
  /** By name, so one that does not exist yet is made on the way. */
  onAdd: (name: string) => void;
  onRemove: (id: string) => void;
};

export function TagOptions({ workspace, value, onAdd, onRemove }: TagOptionsProps) {
  return (
    <OptionList
      multiple
      label="Tags"
      placeholder="Add or find a tag"
      emptyText="No tags yet. Type a name to make one."
      options={workspace.structure.tags.map((tag) => ({
        value: tag.id,
        label: tag.name,
        icon: <Hash aria-hidden className="stroke-[1.75] text-muted-foreground" />,
      }))}
      selected={value}
      onSelect={(id) => (value.includes(id) ? onRemove(id) : onAdd(workspace.tag.get(id)?.name ?? ""))}
      onCreate={(name) => onAdd(name.replace(/^#+/, ""))}
    />
  );
}

type ListOptionsProps = { workspace: Workspace; value: string | null; onPick: (id: string) => void };

export function ListOptions({ workspace, value, onPick }: ListOptionsProps) {
  const { folder, space, structure } = workspace;
  return (
    <OptionList
      label="List"
      placeholder="Find a list"
      emptyText="No list has that name."
      options={structure.lists.map((list) => {
        const Icon = listIcon(list.project);
        const home = folder.get(list.folderId ?? "")?.name ?? space.get(list.spaceId)?.name;
        return {
          value: list.id,
          label: `${list.name} (${home ?? ""})`,
          icon: <Icon aria-hidden className="stroke-[1.75] text-muted-foreground" />,
        };
      })}
      selected={value ? [value] : []}
      onSelect={onPick}
    />
  );
}

type EstimateFieldProps = { value: number | null; onPick: (minutes: number | null) => void };

/** Reads 90, 1h 30m or 2d. Empty takes the estimate away. */
export function EstimateField({ value, onPick }: EstimateFieldProps) {
  const [text, setText] = useState(value ? formatDuration(value) : "");
  const [wrong, setWrong] = useState(false);
  return (
    <form
      className="grid w-64 max-w-full gap-1.5 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const minutes = parseDuration(text);
        if (minutes === null && text.trim() !== "") setWrong(true);
        else onPick(minutes);
      }}
    >
      <input
        autoFocus
        aria-label="Time estimate"
        aria-invalid={wrong || undefined}
        aria-describedby="estimate-help"
        value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setText(event.target.value);
          setWrong(false);
        }}
        placeholder="1h 30m"
        className="h-8.5 w-full rounded-md border border-input bg-background px-3 placeholder:text-muted-foreground aria-invalid:border-destructive"
      />
      <p id="estimate-help" role={wrong ? "alert" : undefined} className={wrong ? "text-meta text-destructive" : "text-meta text-muted-foreground"}>
        {wrong ? "Write a time such as 45m, 1h 30m or 2d." : "Such as 45m, 1h 30m or 2d. A day is 8 hours."}
      </p>
    </form>
  );
}
