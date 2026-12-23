import { useState } from "react";
import type { Priority, Task } from "@/api";
import { PriorityIcon } from "@/components/ui/priority-icon";
import { Segmented } from "@/components/ui/segmented";
import { useShown } from "@/components/ui/use-shown";
import { listsIn, type Scope } from "@/features/data/workspace";
import { useWorkspace } from "@/features/shell/shell-context";
import { breakdown, type Part } from "./progress";

const parts = [
  { value: "list", label: "List" },
  { value: "tag", label: "Tag" },
  { value: "priority", label: "Priority" },
] as const;

/** How much of each list, tag or priority is finished. */
export function Breakdown({ scope, tasks }: { scope: Scope; tasks: readonly Task[] }) {
  const workspace = useWorkspace();
  const several = listsIn(workspace, scope).length > 1;
  const [chosen, setChosen] = useState<Part>(several ? "list" : "tag");
  const by = chosen === "list" && !several ? "tag" : chosen;
  const slices = breakdown(workspace, scope, tasks, by);
  const { limit, more } = useShown(slices.length, 10);
  return (
    <div>
      <Segmented
        label="Divide by"
        value={by}
        onValueChange={setChosen}
        options={several ? parts : parts.slice(1)}
        className="flex *:min-w-0 *:flex-1"
      />
      <ul aria-label={`By ${by}`} className="pt-2">
        {slices.slice(0, limit).map(({ id, name, done, total }) => (
          <li key={id} className="flex h-9 items-center gap-2.5">
            {by === "priority" && <PriorityIcon priority={id as Priority} />}
            <span title={name} className="min-w-0 flex-1 truncate">
              {name}
            </span>
            <Ring part={done / total} />
            <span className="min-w-14 text-right text-muted-foreground tabular-nums">
              {done} of {total}
            </span>
          </li>
        ))}
      </ul>
      {more}
    </div>
  );
}

function Ring({ part }: { part: number }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0 -rotate-90 fill-none stroke-2">
      <circle cx="8" cy="8" r="6.5" className="stroke-input" />
      {part > 0 && <circle cx="8" cy="8" r="6.5" pathLength={1} strokeDasharray={`${part} 1`} className="stroke-done" />}
    </svg>
  );
}
