import { useState } from "react";
import type { Task } from "@/api";
import { Segmented } from "@/components/ui/segmented";
import { useShell } from "@/features/shell/shell-context";
import { TaskOptions } from "./task-options";

const directions = [
  { value: "blockedBy", label: "Blocked by" },
  { value: "blocks", label: "Blocks" },
] as const;

type DependencyPickerProps = { tasks: Task[]; direction: "blockedBy" | "blocks" };

/** Chooses the tasks that come before these ones, or after them. It stays open for the next one. */
export function DependencyPicker({ tasks, direction }: DependencyPickerProps) {
  const { workspace, run } = useShell();
  const [way, setWay] = useState(direction);
  const ids = tasks.map((task) => task.id);
  const linked = (other: Task) =>
    tasks.every((task) => (way === "blockedBy" ? task.blockedBy.includes(other.id) : other.blockedBy.includes(task.id)));
  const chosen = new Set(workspace.tasks.filter(linked).map((task) => task.id));

  function toggle(other: string) {
    const set = chosen.has(other) ? "removeBlocker" : "addBlocker";
    if (way === "blockedBy") run({ kind: "editTasks", ids, edits: [{ set, to: other }] });
    else run({ kind: "editTasks", ids: [other], edits: ids.map((to) => ({ set, to })) });
  }

  return (
    <div className="w-96 max-w-full">
      <div className="px-2 pt-2">
        <Segmented label="Direction" value={way} onValueChange={setWay} options={directions} className="flex *:flex-1" />
      </div>
      <TaskOptions
        key={way}
        label={way === "blockedBy" ? "Blocked by" : "Blocks"}
        placeholder={way === "blockedBy" ? "Find what has to be done first" : "Find what has to wait"}
        near={tasks[0]?.listId}
        without={ids}
        selected={chosen}
        onSelect={toggle}
      />
    </div>
  );
}
