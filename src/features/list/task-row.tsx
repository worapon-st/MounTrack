import { memo } from "react";
import type { Task } from "@/api";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover } from "@/components/ui/popover";
import { isClosed, type Workspace } from "@/features/data/workspace";
import { PropertyPicker } from "@/features/tasks/property-picker";
import { StatusMark } from "@/features/tasks/status-mark";
import { useTaskElement, type TaskView } from "@/features/tasks/use-task-view";
import type { ViewProperty } from "@/features/views/properties";
import { cn } from "@/lib/cn";
import { Cell } from "./cell";
import { TitleEditor } from "./title-editor";

type ContentProps = { task: Task; workspace: Workspace; columns: ViewProperty[]; today: string };

type TaskRowProps = ContentProps & {
  view: TaskView;
  template: string;
  rowIndex: number;
  /** The title is being changed. It gets the new one, or null to keep the old. */
  onRename: ((title: string | null) => void) | null;
};

/** One task in the list. */
export function TaskRow({ view, template, rowIndex, onRename, ...content }: TaskRowProps) {
  const { task } = content;
  const element = useTaskElement<HTMLDivElement>(view, task.id);
  const selected = view.selected.has(task.id);
  return (
    <div
      {...element}
      role="row"
      aria-rowindex={rowIndex}
      aria-selected={selected}
      style={{ gridTemplateColumns: template }}
      className={cn(
        "group/row grid h-11.5 cursor-default items-center border-b px-2 text-muted-foreground -outline-offset-2 transition-colors duration-150 select-none hover:bg-muted",
        selected && "bg-foreground/10 hover:bg-foreground/12",
        view.panel === task.id && !selected && "bg-muted",
      )}
    >
      <span
        role="gridcell"
        className={cn("grid place-items-center opacity-0 group-hover/row:opacity-100", view.selected.size > 0 && "opacity-100")}
      >
        <Checkbox hideLabel tabIndex={-1} label={`Select ${task.title}`} checked={selected} onCheckedChange={() => view.toggle(task.id)} />
      </span>
      {onRename ? (
        <span role="gridcell" className="col-span-2 min-w-0 pr-3 pl-8">
          <TitleEditor title={task.title} onDone={onRename} />
        </span>
      ) : (
        <StatusAndTitle {...content} />
      )}
      <Values {...content} />
    </div>
  );
}

/** These do not change while I move through the list, so a key press skips them. */
const StatusAndTitle = memo(function StatusAndTitle({ task, workspace }: ContentProps) {
  const status = workspace.status.get(task.statusId);
  return (
    <>
      <span role="gridcell" className="grid place-items-center">
        {status && (
          <Popover
            label="Status"
            trigger={
              <button
                type="button"
                tabIndex={-1}
                aria-label={`Status of ${task.title}`}
                className="press grid size-7 place-items-center rounded-md hover:bg-foreground/10"
              >
                <StatusMark status={status} step={workspace.step.get(status.id)} />
              </button>
            }
          >
            {(close) => <PropertyPicker property="status" ids={[task.id]} onDone={close} />}
          </Popover>
        )}
      </span>
      <span role="gridcell" className="min-w-0 pr-3 pl-1">
        <span
          title={task.title}
          className={cn("block truncate", isClosed(workspace, task) ? "line-through" : "text-foreground")}
        >
          {task.title}
        </span>
      </span>
    </>
  );
});

const Values = memo(function Values({ columns, ...content }: ContentProps) {
  return columns.map((property) => (
    <span key={property.by} role="gridcell" className="min-w-0 text-meta">
      <Cell property={property} {...content} />
    </span>
  ));
});
