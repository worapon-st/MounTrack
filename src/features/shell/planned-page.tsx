import { EmptyState } from "@/components/ui/state";
import { pages } from "@/features/tabs/targets";
import { Page } from "./page";

const plans = {
  docs: ["No docs yet", "Docs hold longer writing, with links to your tasks. They are built after tasks."],
  graph: ["Nothing to connect yet", "The graph draws the links between your tasks and docs. It is built with docs."],
  chat: ["No notes yet", "Chat is for quick thoughts that can turn into tasks. It is built after docs."],
  trash: ["Trash is empty", "Deleted items wait here until you empty it. Nothing can be deleted yet."],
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
