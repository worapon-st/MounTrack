import { EmptyState } from "@/components/ui/state";
import { pages } from "@/features/tabs/targets";
import { Page } from "./page";

const plans = {
  chat: ["No notes yet", "Chat is for quick thoughts that can turn into tasks. It is built after docs."],
} as const;

/** A place in the app that is not built yet. It says what will be here. */
export function PlannedPage({ kind }: { kind: keyof typeof plans }) {
  const [title, text] = plans[kind];
  return (
    <Page title={pages[kind].label}>
      <EmptyState icon={pages[kind].icon} title={title}>
        {text}
      </EmptyState>
    </Page>
  );
}
