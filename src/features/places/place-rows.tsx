import { ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { listsIn, type Scope } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { labelOf, TargetIcon } from "@/features/tabs/targets";
import { DueLabel } from "@/features/tasks/due-label";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/cn";

type Count = { done: number; total: number };

/** How many of its tasks every list has finished. Cancelled tasks and subtasks do not count. */
export function useCounts(): ReadonlyMap<string, Count> {
  const { workspace } = useShell();
  return useMemo(() => {
    const counts = new Map<string, Count>();
    for (const task of workspace.tasks) {
      const category = workspace.status.get(task.statusId)?.category;
      if (task.parentId !== null || category === "cancelled") continue;
      const now = counts.get(task.listId) ?? { done: 0, total: 0 };
      now.total += 1;
      if (category === "done") now.done += 1;
      counts.set(task.listId, now);
    }
    return counts;
  }, [workspace]);
}

type PlaceRowsProps = {
  /** A folder is followed by its lists, one step in. */
  scope: Scope;
  counts: ReadonlyMap<string, Count>;
};

/** The folders and lists inside a space or folder, with how far they are. */
export function PlaceRows({ scope, counts }: PlaceRowsProps) {
  const { workspace, open } = useShell();
  const today = useToday();
  const { folders, lists } = workspace.structure;
  const places: { place: Scope; inside: boolean }[] =
    scope.kind === "folder"
      ? listsIn(workspace, scope).map(({ id }) => ({ place: { kind: "list", id }, inside: false }))
      : [
          ...folders
            .filter((folder) => folder.spaceId === scope.id)
            .flatMap((folder) => [
              { place: { kind: "folder", id: folder.id } as const, inside: false },
              ...lists
                .filter((list) => list.folderId === folder.id)
                .map((list) => ({ place: { kind: "list", id: list.id } as const, inside: true })),
            ]),
          ...lists
            .filter((list) => list.spaceId === scope.id && list.folderId === null)
            .map((list) => ({ place: { kind: "list", id: list.id } as const, inside: false })),
        ];

  return (
    <ul className="border-t">
      {places.map(({ place, inside }) => {
        const name = labelOf(place, workspace);
        const project = place.kind === "space" ? undefined : workspace[place.kind].get(place.id)?.project;
        let done = 0;
        let total = 0;
        for (const list of listsIn(workspace, place)) {
          done += counts.get(list.id)?.done ?? 0;
          total += counts.get(list.id)?.total ?? 0;
        }
        return (
          <li key={place.id} className="border-b">
            <button
              type="button"
              onClick={() => open(place)}
              className={cn(
                "group/item flex min-h-11.5 w-full items-center gap-3 py-2 pr-2 text-left transition-colors duration-150 -outline-offset-2 hover:bg-muted",
                inside ? "pl-8" : "pl-2",
              )}
            >
              <TargetIcon target={place} workspace={workspace} className="size-4 text-muted-foreground" />
              <span title={name} className="max-w-1/2 min-w-0 shrink-0 truncate font-medium">
                {name}
              </span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{project?.summary}</span>
              {project?.dueDate && (
                <DueLabel
                  date={project.dueDate}
                  today={today}
                  closed={project.status === "done" || project.status === "cancelled"}
                  className="shrink-0 text-meta text-muted-foreground"
                />
              )}
              <span className="shrink-0 text-right text-meta text-muted-foreground tabular-nums @2xl:w-28">
                {total === 0 ? "No tasks" : `${done} of ${total} done`}
              </span>
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground transition-[translate] duration-150 group-hover/item:translate-x-0.5"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
