import { ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import type { ReactNode } from "react";
import type { TabTarget, Task } from "@/api";
import { IconButton } from "@/components/ui/icon-button";
import { useShell } from "@/features/shell/shell-context";
import { labelOf, TargetIcon } from "@/features/tabs/targets";
import { orderAround } from "@/features/tasks/order";

/** The list the task is in, and the task it is a part of. Both open. */
export function TaskPlace({ task }: { task: Task }) {
  return (
    <nav aria-label="Where it is" className="-ml-2 flex min-w-0 items-center">
      <PlaceButton target={{ kind: "list", id: task.listId }} />
      {task.parentId && (
        <>
          <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <PlaceButton target={{ kind: "task", id: task.parentId }} />
        </>
      )}
    </nav>
  );
}

function PlaceButton({ target }: { target: TabTarget }) {
  const { workspace, open } = useShell();
  const label = labelOf(target, workspace);
  return (
    <button
      type="button"
      title={label}
      onClick={() => open(target)}
      className="press flex h-8.5 min-w-0 items-center gap-2 rounded-md px-2 hover:bg-accent"
    >
      <TargetIcon target={target} workspace={workspace} />
      <span className="truncate">{label}</span>
    </button>
  );
}

/** The task before and after this one, in the order of the view it was opened from. */
export function useBeside(id: string) {
  const { workspace } = useShell();
  const order = orderAround(workspace, id);
  const index = order.indexOf(id);
  return { index, total: order.length, previous: order[index - 1], next: order[index + 1] };
}

/** 4 of 8, with the arrows to walk through them. */
export function TaskSteps({ id, onStep, children }: { id: string; onStep: (id: string) => void; children: ReactNode }) {
  const { index, total, previous, next } = useBeside(id);
  return (
    <div className="flex shrink-0 items-center gap-1">
      {index >= 0 && total > 1 && (
        <>
          <span className="mr-1.5 text-meta whitespace-nowrap text-muted-foreground tabular-nums">
            {index + 1} of {total}
          </span>
          <IconButton
            icon={ChevronUp}
            size="sm"
            label="Previous task"
            keys={["K"]}
            aria-disabled={!previous}
            className="aria-disabled:opacity-50"
            onClick={() => previous && onStep(previous)}
          />
          <IconButton
            icon={ChevronDown}
            size="sm"
            label="Next task"
            keys={["J"]}
            aria-disabled={!next}
            className="aria-disabled:opacity-50"
            onClick={() => next && onStep(next)}
          />
        </>
      )}
      {children}
    </div>
  );
}
