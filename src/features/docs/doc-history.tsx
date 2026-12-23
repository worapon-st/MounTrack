import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useState } from "react";
import type { DocVersion } from "@/api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Loading } from "@/components/ui/state";
import { toast } from "@/components/ui/toast";
import { versionsQuery } from "@/features/data/queries";
import { MarkdownEditor } from "@/features/editor/markdown-editor";
import { useShell } from "@/features/shell/shell-context";
import { cn } from "@/lib/cn";
import { formatMoment } from "@/lib/date";

/** Older texts of a doc. Going back is a change like any other, so it can be undone. */
export function DocHistory({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton icon={History} size="sm" label="Older versions" onClick={() => setOpen(true)} />
      {open && <Versions id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

function Versions({ id, onClose }: { id: string; onClose: () => void }) {
  const { run } = useShell();
  const { data, error } = useQuery(versionsQuery(id));
  const [chosen, setChosen] = useState<DocVersion | null>(null);
  const shown = chosen ?? data?.[0];

  function restore(version: DocVersion) {
    run({ kind: "editDoc", id, edits: [{ set: "body", to: version.body }] });
    toast({ message: `Went back to the text of ${formatMoment(version.until)}.` });
    onClose();
  }

  return (
    <Dialog title="Older versions" onClose={onClose} className="w-[min(56rem,calc(100vw-2rem))]">
      {error && <p className="px-5 pb-5 text-destructive">{error.message}</p>}
      {!data && !error && (
        <div className="px-5 pb-5">
          <Loading label="Looking for older versions" />
        </div>
      )}
      {data && !shown && (
        <p className="px-5 pb-6 text-muted-foreground">
          There are none yet. A version is kept each time you come back to a doc and change it.
        </p>
      )}
      {data && shown && (
        <div className="mt-3 grid h-[min(34rem,70vh)] grid-cols-[13rem_minmax(0,1fr)] border-t">
          <ul aria-label="Versions" className="scroll-quiet overflow-y-auto border-r p-2">
            {data.map((version) => (
              <li key={version.id}>
                <button
                  type="button"
                  aria-current={version.id === shown.id || undefined}
                  onClick={() => setChosen(version)}
                  className={cn(
                    "h-8.5 w-full rounded-md px-3 text-left tabular-nums -outline-offset-2 hover:bg-accent",
                    version.id === shown.id && "bg-accent font-medium",
                  )}
                >
                  {formatMoment(version.until)}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex min-h-0 flex-col">
            <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-7 py-5">
              <MarkdownEditor key={shown.id} readOnly label="This version" value={shown.body} />
            </div>
            <div className="flex justify-end border-t px-4 py-3">
              <Button variant="primary" onClick={() => restore(shown)}>
                Go back to this version
              </Button>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
