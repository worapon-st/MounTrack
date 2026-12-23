import { FileText, Plus } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/state";
import { MissingPage } from "@/features/project/missing-page";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { newDoc, showDoc } from "./doc-menu";
import { DocTree } from "./doc-tree";
import { OpenDoc } from "./open-doc";

/** All docs beside the open one. Without an id it opens the last one. */
export function DocsPage({ id }: { id?: string | undefined }) {
  const shell = useShell();
  const { workspace, settings, changeSettings } = shell;
  const last = settings.lastView["docs"] ?? "";
  const shown = id ?? (workspace.doc.has(last) ? last : workspace.docsIn.get("")?.[0]?.id);
  const doc = shown === undefined ? undefined : workspace.doc.get(shown);

  const remember = doc && doc.id !== last ? doc.id : null;
  useEffect(() => {
    if (remember) changeSettings({ lastView: { ...settings.lastView, docs: remember } });
  });

  return (
    <div className="@container/docs flex min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 gap-2">
        <DocTree active={doc?.id} className="@max-[42rem]/docs:hidden" />
        {doc && <OpenDoc key={doc.id} doc={doc} />}
        {!doc && shown !== undefined && <MissingPage kind="doc" />}
        {shown === undefined && (
          <Page title="Docs">
            <EmptyState
              icon={FileText}
              title="No docs yet"
              action={
                <Button variant="primary" onClick={() => newDoc(shell, null, (made) => showDoc(shell, made))}>
                  <Plus /> Create doc
                </Button>
              }
            >
              A doc holds longer writing, such as a plan, a guide or a journal. Type [[ in it to link to your tasks.
            </EmptyState>
          </Page>
        )}
      </div>
    </div>
  );
}
