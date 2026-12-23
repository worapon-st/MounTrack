import type { Task, TaskEdit } from "@/api";
import { DatePicker } from "@/components/ui/date-picker";
import { useShell, type Property } from "@/features/shell/shell-context";
import { DependencyPicker } from "./dependency-picker";
import { CategoryOptions, EstimateField, ListOptions, PriorityOptions, StatusOptions, TagOptions } from "./options";
import { RepeatPicker } from "./repeat-picker";

type PropertyPickerProps = { property: Property; ids: string[]; onDone: () => void };

/** Changes one property of one or several tasks, and is done after a choice. Tags stay open for the next one. */
export function PropertyPicker({ property, ids, onDone }: PropertyPickerProps) {
  const { workspace, run } = useShell();
  const tasks = ids.map((id) => workspace.task.get(id)).filter((task) => task !== undefined);
  const [first] = tasks;
  if (!first) return null;

  const edit = (...edits: TaskEdit[]) => run({ kind: "editTasks", ids: tasks.map((task) => task.id), edits });
  const pick = (...edits: TaskEdit[]) => {
    edit(...edits);
    onDone();
  };
  /** What all of them have, or null when they differ. */
  const shared = <T,>(read: (task: Task) => T): T | null =>
    tasks.every((task) => read(task) === read(first)) ? read(first) : null;

  switch (property) {
    case "status": {
      const statuses = workspace.statusesOf(first.listId);
      if (tasks.every((task) => workspace.statusesOf(task.listId) === statuses)) {
        return (
          <StatusOptions
            workspace={workspace}
            statuses={statuses}
            value={shared((task) => task.statusId)}
            onPick={(to) => pick({ set: "status", to })}
          />
        );
      }
      return (
        <CategoryOptions
          value={shared((task) => workspace.status.get(task.statusId)?.category ?? null)}
          onPick={(to) => pick({ set: "category", to })}
        />
      );
    }
    case "priority":
      return <PriorityOptions value={shared((task) => task.priority)} onPick={(to) => pick({ set: "priority", to })} />;
    case "start":
      return <DatePicker label="Start date" value={shared((task) => task.startDate)} onChange={(to) => pick({ set: "start", to })} />;
    case "due":
      return (
        <DatePicker
          label="Due date"
          value={shared((task) => task.dueDate)}
          onChange={(to) => pick({ set: "due", to })}
          time={shared((task) => task.dueTime)}
          onTimeChange={(to) => edit({ set: "dueTime", to })}
        />
      );
    case "repeat":
      return <RepeatPicker value={tasks.length === 1 ? first.repeat : null} due={first.dueDate} onPick={(to) => pick({ set: "repeat", to })} />;
    case "estimate":
      return <EstimateField value={shared((task) => task.estimateMinutes)} onPick={(to) => pick({ set: "estimate", to })} />;
    case "tags":
      return (
        <TagOptions
          workspace={workspace}
          value={first.tags.filter((tag) => tasks.every((task) => task.tags.includes(tag)))}
          onAdd={(to) => edit({ set: "addTag", to })}
          onRemove={(to) => edit({ set: "removeTag", to })}
        />
      );
    case "blockedBy":
    case "blocks":
      return <DependencyPicker tasks={tasks} direction={property} />;
    case "list":
      return <ListOptions workspace={workspace} value={shared((task) => task.listId)} onPick={(to) => pick({ set: "list", to })} />;
  }
}
