import type { Action, ItemRef } from "@/api";
import { kindNames } from "@/features/data/writer";
import { useShell } from "@/features/shell/shell-context";
import type { ItemTarget } from "@/features/tabs/targets";
import { nameOf } from "./delete-items";
import { NameDialog } from "./name-dialog";

/** Creates something, then opens it. */
function useCreateAndOpen() {
  const { write, open, setOverlay } = useShell();
  return async (kind: ItemTarget["kind"], action: Action) => {
    const { id } = await write(action);
    setOverlay(null);
    if (id) open({ kind, id });
  };
}

export function NewSpaceDialog({ initialName, onClose }: { initialName: string; onClose: () => void }) {
  const create = useCreateAndOpen();
  return (
    <NameDialog
      title="New space"
      about="A space holds the folders, lists and tasks of one part of your life."
      placeholder="Personal"
      initial={initialName}
      action="Create space"
      onSubmit={(name) => create("space", { kind: "createSpace", name })}
      onClose={onClose}
    />
  );
}

export function NewFolderDialog({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const create = useCreateAndOpen();
  return (
    <NameDialog
      title="New folder"
      about="A folder keeps lists together. You can also put lists straight into the space."
      placeholder="Side projects"
      action="Create folder"
      onSubmit={(name) => create("folder", { kind: "createFolder", spaceId, name })}
      onClose={onClose}
    />
  );
}

export function NewListDialog({ spaceId, folderId, onClose }: { spaceId: string; folderId: string | null; onClose: () => void }) {
  const create = useCreateAndOpen();
  return (
    <NameDialog
      title="New list"
      about="A list holds tasks. Give it a summary and dates, and it becomes a project."
      placeholder="Reading list"
      action="Create list"
      onSubmit={(name) => create("list", { kind: "createList", spaceId, folderId, name })}
      onClose={onClose}
    />
  );
}

export function RenameDialog({ item, onClose }: { item: ItemRef; onClose: () => void }) {
  const { workspace, write } = useShell();
  const kind = kindNames[item.kind][0];
  const { id } = item;
  const rename = (name: string): Action => {
    if (item.kind === "task") return { kind: "editTasks", ids: [id], edits: [{ set: "title", to: name }] };
    if (item.kind === "doc") return { kind: "editDoc", id, edits: [{ set: "title", to: name }] };
    return { kind: "rename", item, name };
  };
  return (
    <NameDialog
      title={`Rename ${kind}`}
      label={item.kind === "task" || item.kind === "doc" ? "Title" : "Name"}
      initial={nameOf(workspace, item)}
      action="Rename"
      onSubmit={async (name) => {
        await write(rename(name));
        onClose();
      }}
      onClose={onClose}
    />
  );
}
