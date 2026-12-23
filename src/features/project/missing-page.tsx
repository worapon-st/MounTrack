import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/state";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import type { ItemTarget } from "@/features/tabs/targets";

/** A tab can outlive what it shows. */
export function MissingPage({ kind }: { kind: ItemTarget["kind"] }) {
  const { open } = useShell();
  return (
    <Page title={`Missing ${kind}`}>
      <EmptyState
        icon={CircleHelp}
        title={`This ${kind} is not here`}
        action={<Button onClick={() => open({ kind: "trash" })}>Open Trash</Button>}
      >
        It was removed since you opened this tab. If it is in the Trash, you can restore it.
      </EmptyState>
    </Page>
  );
}
