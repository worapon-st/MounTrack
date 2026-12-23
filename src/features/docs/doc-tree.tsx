import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Decide, SuggestedText } from "@/components/agent/suggestion";
import { useAgent } from "@/features/agent/agent-context";
import { IconButton } from "@/components/ui/icon-button";
import { deleteItems } from "@/features/places/delete-items";
import { useShell } from "@/features/shell/shell-context";
import { SidebarRow, stepThroughRows, TreeRow } from "@/features/shell/sidebar-row";
import { TargetIcon } from "@/features/tabs/targets";
import { cn } from "@/lib/cn";
import { docMenu, newDoc, showDoc } from "./doc-menu";

/** All docs, one inside the other. */
export function DocTree({ active, className }: { active: string | undefined; className?: string }) {
  const shell = useShell();
  const { workspace, settings, changeSettings, setOverlay } = shell;
  const { waiting, approve, reject } = useAgent();
  const closed = new Set(settings.closed);
  const show = (id: string) => showDoc(shell, id);

  function toggle(id: string) {
    const others = settings.closed.filter((other) => other !== id);
    changeSettings({ closed: closed.has(id) ? others : [...others, id] });
  }

  const rows = (parent: string, depth: number): ReactNode =>
    (workspace.docsIn.get(parent) ?? []).map((doc) => {
      const holds = workspace.docsIn.has(doc.id);
      return [
        <TreeRow
          key={doc.id}
          depth={depth}
          group="docs"
          icon={<TargetIcon target={{ kind: "doc", id: doc.id }} workspace={workspace} />}
          label={doc.title}
          active={active === doc.id}
          menu={() => docMenu(shell, doc)}
          onClick={() => show(doc.id)}
          onKeyDown={(event) => {
            if (event.key === "F2") setOverlay({ kind: "rename", item: { kind: "doc", id: doc.id } });
            else if (event.key === "Delete") deleteItems(shell, [{ kind: "doc", id: doc.id }]);
            else return;
            event.preventDefault();
          }}
          {...(holds && { open: !closed.has(doc.id), onToggle: () => toggle(doc.id) })}
        />,
        holds && !closed.has(doc.id) && rows(doc.id, depth + 1),
      ];
    });

  return (
    <nav
      aria-label="Docs"
      onKeyDown={stepThroughRows}
      className={cn("scroll-quiet flex min-h-0 w-54 shrink-0 flex-col overflow-y-auto rounded-xl border bg-background", className)}
    >
      <header className="sticky top-0 z-10 flex min-h-14 items-center justify-between bg-background pr-2.5 pl-5">
        <h2 className="text-section">Docs</h2>
        <IconButton icon={Plus} size="sm" label="Create doc" onClick={() => newDoc(shell, null, show)} />
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5 px-2.5 pb-4">
        {rows("", 0)}
        {waiting.newDocs.map((suggestion) => (
          <div key={suggestion.id} title={suggestion.reason} className="flex min-h-9 items-center gap-2 py-1 pr-0.5 pl-2.5">
            <SuggestedText className="min-w-0 flex-1 truncate">{suggestion.title}</SuggestedText>
            <Decide name={`new doc ${suggestion.title}`} outOfDate={suggestion.outOfDate} onApprove={() => approve([suggestion])} onReject={() => reject([suggestion])} />
          </div>
        ))}
        {workspace.structure.docs.length === 0 && (
          <SidebarRow depth={0} icon={<Plus aria-hidden />} label="Create your first doc" onClick={() => newDoc(shell, null, show)} />
        )}
      </div>
    </nav>
  );
}
