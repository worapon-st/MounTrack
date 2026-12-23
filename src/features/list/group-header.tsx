import { ChevronDown, Plus } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import type { Workspace } from "@/features/data/workspace";
import { GroupMark } from "@/features/tasks/group-mark";
import type { Group } from "@/features/views/arrange";
import { cn } from "@/lib/cn";

type GroupHeaderProps = {
  group: Group;
  workspace: Workspace;
  rowIndex: number;
  open: boolean;
  onFold: () => void;
  onAdd: () => void;
};

/** The name of a section. It folds, and a task can be added to it. */
export function GroupHeader({ group, workspace, rowIndex, open, onFold, onAdd }: GroupHeaderProps) {
  return (
    <div role="row" aria-rowindex={rowIndex} className="flex h-11 items-end border-b px-1 pb-1">
      <span role="gridcell" className="flex min-w-0 flex-1 items-center gap-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={onFold}
          className="flex h-8 min-w-0 items-center gap-2 rounded-md px-2 font-medium transition-colors duration-150 -outline-offset-2 hover:bg-muted"
        >
          <ChevronDown
            aria-hidden
            className={cn("size-3.5 shrink-0 text-muted-foreground transition-[rotate] duration-150", !open && "-rotate-90")}
          />
          <GroupMark group={group} workspace={workspace} />
          <span className="truncate">{group.name}</span>
          <span className="font-normal text-muted-foreground tabular-nums">{group.tasks.length}</span>
        </button>
        <IconButton icon={Plus} size="sm" label={`Add a task to ${group.name}`} onClick={onAdd} />
      </span>
    </div>
  );
}
