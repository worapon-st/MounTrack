import type { ReactNode } from "react";
import type { Task } from "@/api";
import { Popover } from "@/components/ui/popover";
import type { Workspace } from "@/features/data/workspace";
import type { Property } from "@/features/shell/shell-context";
import { PropertyPicker } from "@/features/tasks/property-picker";
import { PropertyValue } from "@/features/tasks/property-value";
import type { ViewProperty } from "@/features/views/properties";
import { FieldPicker } from "@/features/tasks/field-picker";

const editable: Record<string, Property> = {
  status: "status",
  priority: "priority",
  start: "start",
  due: "due",
  estimate: "estimate",
  left: "estimate",
  tags: "tags",
  list: "list",
};

type CellProps = { property: ViewProperty; task: Task; workspace: Workspace; today: string };

/** One value in a row. A click changes it there. */
export function Cell({ property, task, workspace, today }: CellProps) {
  const value = <PropertyValue by={property.by} task={task} workspace={workspace} today={today} limit={2} />;
  const known = editable[property.by];
  const { field } = property;
  let picker: ((close: () => void) => ReactNode) | null = null;
  if (known) picker = (close) => <PropertyPicker property={known} ids={[task.id]} onDone={close} />;
  else if (field) picker = (close) => <FieldPicker field={field} task={task} onDone={close} />;

  if (!picker) return <span className="flex min-w-0 items-center gap-3 overflow-hidden px-2">{value}</span>;
  return (
    <Popover
      label={property.name}
      trigger={
        <button
          type="button"
          tabIndex={-1}
          aria-label={`${property.name} of ${task.title}`}
          className="flex h-8.5 w-full min-w-0 items-center gap-3 overflow-hidden rounded-md px-2 text-left -outline-offset-2 transition-colors duration-150 hover:bg-foreground/8 hover:text-foreground data-[state=open]:bg-foreground/8"
        >
          {value}
        </button>
      }
    >
      {picker}
    </Popover>
  );
}
