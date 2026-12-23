import { FileText } from "lucide-react";
import type { AppError } from "@/api";
import { Dialog } from "@/components/ui/dialog";
import { OptionList } from "@/components/ui/option-list";
import { useShell } from "@/features/shell/shell-context";
import { complain } from "@/features/task/use-changes";

/** Asks for a doc. A title that no doc has makes a new one. */
export function PickDoc({ onPick, onClose }: { onPick: (id: string, title: string) => void; onClose: () => void }) {
  const { workspace, write } = useShell();
  return (
    <Dialog title="Choose a doc" hideTitle onClose={onClose} className="w-fit overflow-hidden">
      <OptionList
        label="Docs"
        placeholder="Find or create a doc"
        emptyText="No docs yet. Type a title to make one."
        options={workspace.structure.docs.map(({ id, title }) => ({ value: id, label: title, icon: <FileText aria-hidden className="stroke-[1.75]" /> }))}
        selected={[]}
        onSelect={(id) => {
          onClose();
          onPick(id, workspace.doc.get(id)?.title ?? "");
        }}
        onCreate={(title) => {
          onClose();
          write({ kind: "createDoc", parentId: null, title, body: "" }).then(
            ({ id }) => id && onPick(id, title),
            (error: AppError) => complain(error.message),
          );
        }}
      />
    </Dialog>
  );
}
