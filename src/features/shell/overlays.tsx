import { ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Palette } from "@/features/palette/palette";
import { NewFolderDialog, NewListDialog, NewSpaceDialog, RenameDialog } from "@/features/places/place-dialogs";
import type { AppCommand } from "@/features/shortcuts/commands";
import { ShortcutsDialog } from "@/features/shortcuts/shortcuts-dialog";
import { FieldsDialog } from "@/features/setup/fields-dialog";
import { StatusesDialog } from "@/features/setup/statuses-dialog";
import { NewTaskDialog } from "@/features/tasks/new-task-dialog";
import { PropertyPicker } from "@/features/tasks/property-picker";
import { useShell, type Property } from "./shell-context";

const propertyNames: Record<Property, string> = {
  status: "Status",
  priority: "Priority",
  start: "Start date",
  due: "Due date",
  repeat: "Repeat",
  estimate: "Time estimate",
  tags: "Tags",
  blockedBy: "Blocked by",
  blocks: "Blocks",
  list: "Move to a list",
};

/** The one dialog that is open, if any. */
export function Overlays({ commands }: { commands: AppCommand[] }) {
  const { overlay, setOverlay, workspace } = useShell();
  const onClose = () => setOverlay(null);
  switch (overlay?.kind) {
    case undefined:
      return null;
    case "palette":
      return <Palette commands={commands} onClose={onClose} />;
    case "shortcuts":
      return <ShortcutsDialog commands={commands} onClose={onClose} />;
    case "newSpace":
      return <NewSpaceDialog initialName={overlay.name} onClose={onClose} />;
    case "newFolder":
      return <NewFolderDialog spaceId={overlay.spaceId} onClose={onClose} />;
    case "newList":
      return <NewListDialog spaceId={overlay.spaceId} folderId={overlay.folderId} onClose={onClose} />;
    case "rename":
      return <RenameDialog item={overlay.item} onClose={onClose} />;
    case "newTask":
      if (workspace.structure.lists.length === 0) return <NoListYet onClose={onClose} />;
      return <NewTaskDialog listId={overlay.listId} title={overlay.title} edits={overlay.edits} onClose={onClose} />;
    case "pick":
      return (
        <Dialog title={propertyNames[overlay.property]} hideTitle onClose={onClose} className="w-fit overflow-hidden">
          <PropertyPicker property={overlay.property} ids={overlay.ids} onDone={onClose} />
        </Dialog>
      );
    case "statuses":
      return <StatusesDialog owner={overlay.owner} onClose={onClose} />;
    case "fields":
      return <FieldsDialog owner={overlay.owner} onClose={onClose} />;
  }
}

/** A task needs a list, and a list needs a space. */
function NoListYet({ onClose }: { onClose: () => void }) {
  const { workspace, setOverlay } = useShell();
  const [space] = workspace.structure.spaces;
  return (
    <Dialog title="Make a list first" onClose={onClose}>
      <div className="grid justify-items-start gap-4 px-5 pt-1.5 pb-5">
        <p className="text-muted-foreground">
          {space ? "Every task is in a list, such as Reading list or Kitchen." : "Every task is in a list, and lists are in a space. Start with a space."}
        </p>
        <Button
          variant="primary"
          autoFocus
          onClick={() => setOverlay(space ? { kind: "newList", spaceId: space.id, folderId: null } : { kind: "newSpace", name: "" })}
        >
          <ListPlus /> {space ? "Create list" : "Create space"}
        </Button>
      </div>
    </Dialog>
  );
}
