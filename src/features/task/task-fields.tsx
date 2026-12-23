import { Link, SquareCheck } from "lucide-react";
import type { Field, Task } from "@/api";
import { IconButton } from "@/components/ui/icon-button";
import { Popover } from "@/components/ui/popover";
import { useWorkspace } from "@/features/shell/shell-context";
import { FieldPicker } from "@/features/tasks/field-picker";
import { fieldText } from "@/features/tasks/property-value";
import { fieldsOf } from "@/features/views/properties";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import { openLink } from "./use-changes";

const adds: Record<Field["type"], string> = {
  text: "Add text",
  number: "Add a number",
  select: "Choose one",
  multiSelect: "Choose some",
  date: "Add a date",
  checkbox: "Not checked",
  url: "Add a link",
};

/** The custom fields that the list of this task has, one quiet row each. */
export function TaskFields({ task }: { task: Task }) {
  const workspace = useWorkspace();
  const fields = fieldsOf(workspace, { kind: "list", id: task.listId });
  if (fields.length === 0) return null;
  return (
    <dl aria-label="Custom fields" className="grid grid-cols-1">
      {fields.map((field) => (
        <div key={field.id} className="flex items-start gap-3">
          <dt className="w-29.5 shrink-0 py-1.75 wrap-anywhere text-muted-foreground">{field.name}</dt>
          <dd className="flex min-w-0 flex-1 items-start gap-1">
            <FieldValueButton field={field} task={task} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function FieldValueButton({ field, task }: { field: Field; task: Task }) {
  const today = useToday();
  const value = task.fields[field.id];
  const text = value === undefined || value === false ? "" : fieldText(field, value, today);
  const url = field.type === "url" && typeof value === "string" ? value : null;
  return (
    <>
      <Popover
        label={field.name}
        trigger={
          <button
            type="button"
            className={cn(
              "-ml-2 flex min-h-8.5 min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left wrap-anywhere transition-colors duration-150 hover:bg-accent",
              text === "" && "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="sr-only">{field.name}: </span>
            {field.type === "checkbox" && value === true && <SquareCheck aria-hidden className="size-4 shrink-0 stroke-[1.75]" />}
            {text === "" ? adds[field.type] : field.type === "checkbox" ? "Checked" : text}
          </button>
        }
      >
        {(close) => <FieldPicker field={field} task={task} onDone={close} />}
      </Popover>
      {url && <IconButton icon={Link} size="sm" label={`Open ${text}`} className="mt-0.75" onClick={() => openLink(url)} />}
    </>
  );
}
