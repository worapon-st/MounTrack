import { Box, Plus, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/state";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { formatLongDay } from "@/lib/date";

export function TodayPage() {
  const { spaces, open, setOverlay } = useShell();
  return (
    <Page title={formatLongDay(new Date())}>
      <EmptyState
        icon={Sun}
        title="Nothing to do today"
        action={
          spaces.length === 0 ? (
            <Button variant="primary" onClick={() => setOverlay({ kind: "newSpace", name: "" })}>
              <Plus /> Create your first space
            </Button>
          ) : (
            <Button onClick={() => open({ kind: "projects" })}>
              <Box /> Open Projects
            </Button>
          )
        }
      >
        Tasks are the next part to be built. The ones due today will show here.
      </EmptyState>
    </Page>
  );
}
