import { useMemo } from "react";
import type { Task } from "@/api";
import { useShown } from "@/components/ui/use-shown";
import { TaskRow } from "@/features/list/task-row";
import { useRenaming } from "@/features/list/use-renaming";
import { fitting, widthOf } from "@/features/list/columns";
import { useWorkspace } from "@/features/shell/shell-context";
import { TaskMenuArea } from "@/features/tasks/task-menu-area";
import type { TaskView } from "@/features/tasks/use-task-view";
import { propertiesOf, type ViewProperty } from "@/features/views/properties";

/** The ones that say what is urgent come first, because the last ones go when there is less room. */
const shown = ["left", "due", "priority", "list"];
const timeLeft: ViewProperty = { by: "left", name: "Time left", kind: "number", read: (task) => task.estimateMinutes };

type DoTodayProps = { tasks: Task[]; view: TaskView; width: number; today: string; more: ReturnType<typeof useShown>["more"] };

/** Tasks from every list, in rows that work the same as in a list. */
export function DoToday({ tasks, view, width, today, more }: DoTodayProps) {
  const workspace = useWorkspace();
  const renaming = useRenaming(view);
  const columns = useMemo(() => {
    const [space] = workspace.structure.spaces;
    const properties = space ? propertiesOf(workspace, { kind: "space", id: space.id }) : [];
    return fitting(
      shown.flatMap((by) => (by === "left" ? timeLeft : properties.find((property) => property.by === by)) ?? []),
      width,
    );
  }, [workspace, width]);
  const template = ["1.75rem", "2rem", "minmax(0, 1fr)", ...columns.map((property) => `${widthOf(property) / 16}rem`)].join(" ");

  return (
    <>
      <div role="grid" aria-label="Do today" aria-multiselectable className="border-t">
        <TaskMenuArea view={view} onRename={renaming.start}>
          <div role="rowgroup">
            {tasks.map((task, index) => (
              <TaskRow
                key={task.id}
                task={task}
                workspace={workspace}
                view={view}
                columns={columns}
                template={template}
                today={today}
                rowIndex={index + 1}
                onRename={renaming.onRename(task.id)}
              />
            ))}
          </div>
        </TaskMenuArea>
      </div>
      {more && <div className="pt-3">{more}</div>}
    </>
  );
}
