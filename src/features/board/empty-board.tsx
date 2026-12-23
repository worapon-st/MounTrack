import { FilterX, ListPlus, SquareKanban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/state";
import type { Scope } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { useView } from "@/features/views/use-view";

/** A space or a folder that holds no list has nowhere to put a task. */
export function NoLists({ scope }: { scope: Scope }) {
  const { workspace, setOverlay } = useShell();
  const folder = workspace.folder.get(scope.id);
  const create = () => setOverlay({ kind: "newList", spaceId: folder?.spaceId ?? scope.id, folderId: folder?.id ?? null });
  return (
    <div className="px-9 pt-4">
      <EmptyState
        icon={SquareKanban}
        title="No lists here yet"
        action={
          <Button variant="primary" onClick={create}>
            <ListPlus /> Create list
          </Button>
        }
      >
        Tasks are in lists. Make one, and its tasks show here as cards.
      </EmptyState>
    </div>
  );
}

export function AllFiltered({ scope }: { scope: Scope }) {
  const { change } = useView(scope, "board");
  return (
    <div className="px-9 pt-4">
      <EmptyState icon={FilterX} title="No task matches the filter" action={<Button onClick={() => change({ filters: [] })}>Clear the filter</Button>}>
        The tasks are still here. The filter hides all of them.
      </EmptyState>
    </div>
  );
}
