import { Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/state";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";

export function SpacePage({ id }: { id: string }) {
  const { spaces, open } = useShell();
  const space = spaces.find((candidate) => candidate.id === id);
  if (!space) {
    return (
      <Page title="Missing space">
        <EmptyState
          icon={Layers}
          title="This space is not here"
          action={<Button onClick={() => open({ kind: "projects" })}>Open Projects</Button>}
        >
          It may have been removed since you opened this tab.
        </EmptyState>
      </Page>
    );
  }
  return (
    <Page title={space.name}>
      <EmptyState icon={Layers} title="Nothing in this space yet">
        Folders, lists and tasks are the next part to be built. They will show here.
      </EmptyState>
    </Page>
  );
}
