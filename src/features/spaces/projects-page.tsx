import { ChevronRight, Layers, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/state";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { formatDay } from "@/lib/date";

export function ProjectsPage() {
  const { spaces, open, setOverlay } = useShell();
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
    <Page title="Projects" actions={create}>
      <ul className="border-t">
        {spaces.map((space) => (
          <li key={space.id} className="border-b">
            <button
              type="button"
              onClick={() => open({ kind: "space", id: space.id })}
              className="group/item flex min-h-11.5 w-full items-center gap-3 px-2 py-2.5 text-left transition-colors duration-150 -outline-offset-2 hover:bg-muted"
            >
              <Layers aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-medium">{space.name}</span>
              <span className="shrink-0 text-meta text-muted-foreground tabular-nums">
                Created {formatDay(new Date(space.createdAt))}
              </span>
              <ChevronRight
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground transition-[translate] duration-150 group-hover/item:translate-x-0.5"
              />
            </button>
          </li>
        ))}
      </ul>
    </Page>
  );
}
