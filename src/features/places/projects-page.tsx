import { ChevronRight, Layers, ListPlus, Plus } from "lucide-react";
import { AgentBar } from "@/features/agent/agent-bar";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { EmptyState } from "@/components/ui/state";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { PlaceRows, useCounts } from "./place-rows";

/** Every space with what is in it. */
export function ProjectsPage() {
  const { workspace, open, setOverlay } = useShell();
  const { spaces, lists } = workspace.structure;
  const counts = useCounts();
  const create = (
    <Button variant="primary" onClick={() => setOverlay({ kind: "newSpace", name: "" })}>
      <Plus /> Create space
    </Button>
  );
  if (spaces.length === 0) {
    return (
      <Page title="Projects">
        <EmptyState icon={Layers} title="Start with a space" action={create}>
          A space is one part of your life, such as Work or Home. Folders, lists and tasks go inside it.
        </EmptyState>
      </Page>
    );
  }
  return (
    <Page title="Projects" actions={create} bar={<AgentBar sticky placeholder="Ask what is late, or what to do next" />}>
      <div className="grid grid-cols-1 gap-8">
        {spaces.map((space) => {
          const newList = () => setOverlay({ kind: "newList", spaceId: space.id, folderId: null });
          return (
            <section key={space.id} aria-label={space.name}>
              <header className="flex items-center gap-1 pb-1.5">
                <h2 className="min-w-0 text-section">
                  <button
                    type="button"
                    onClick={() => open({ kind: "space", id: space.id })}
                    className="group/item -ml-2 flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 transition-colors duration-150 hover:bg-muted"
                  >
                    <span className="truncate">{space.name}</span>
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground transition-[translate] duration-150 group-hover/item:translate-x-0.5"
                    />
                  </button>
                </h2>
                <IconButton icon={ListPlus} size="sm" label={`New list in ${space.name}`} onClick={newList} />
              </header>
              {lists.some((list) => list.spaceId === space.id) ? (
                <PlaceRows scope={{ kind: "space", id: space.id }} counts={counts} />
              ) : (
                <p className="border-t pt-3 text-muted-foreground">
                  No lists yet.{" "}
                  <button type="button" className="rounded-sm text-foreground underline underline-offset-3" onClick={newList}>
                    Create the first one
                  </button>
                </p>
              )}
            </section>
          );
        })}
      </div>
    </Page>
  );
}
