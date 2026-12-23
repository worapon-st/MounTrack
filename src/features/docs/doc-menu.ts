import { ArrowDown, ArrowUp, FilePlus2, FileText, FolderInput, Pencil, Trash2 } from "lucide-react";
import type { AppError, Doc } from "@/api";
import type { MenuItem } from "@/components/ui/menu";
import type { Workspace } from "@/features/data/workspace";
import { deleteItems } from "@/features/places/delete-items";
import { favouriteItem } from "@/features/places/place-menu";
import type { Shell } from "@/features/shell/shell-context";
import { replaceTab } from "@/features/tabs/tabs";
import { complain } from "@/features/task/use-changes";

export const NEW_TITLE = "Untitled";

/** Shows a doc in the tab I am in. */
export const showDoc = ({ changeTabs }: Shell, id: string) => changeTabs((open) => replaceTab(open, { kind: "doc", id }));

/** Makes an empty doc and shows it. Its title is ready to be typed over. */
export function newDoc(shell: Shell, parentId: string | null, show: (id: string) => void = (id) => shell.open({ kind: "doc", id })) {
  shell.write({ kind: "createDoc", parentId, title: NEW_TITLE, body: "" }).then(
    ({ id }) => id && show(id),
    (error: AppError) => complain(error.message),
  );
}

/** Everything that can be done to a doc. The tree and the doc itself share it. */
export function docMenu(shell: Shell, doc: Doc): MenuItem[] {
  const { workspace, run, setOverlay } = shell;
  const { id } = doc;
  const item = { kind: "doc", id } as const;
  const beside = (workspace.docsIn.get(doc.parentId ?? "") ?? []).map((other) => other.id);
  const index = beside.indexOf(id);
  const moveTo = (parent: string | null) => run({ kind: "editDoc", id, edits: [{ set: "parent", to: parent }] });
  return [
    { label: "New doc inside", icon: FilePlus2, onSelect: () => newDoc(shell, id) },
    "separator",
    { label: "Rename", icon: Pencil, keys: ["F2"], onSelect: () => setOverlay({ kind: "rename", item }) },
    favouriteItem(shell, item),
    { label: "Move up", icon: ArrowUp, disabled: index <= 0, onSelect: () => run({ kind: "place", item, after: beside[index - 2] ?? null }) },
    {
      label: "Move down",
      icon: ArrowDown,
      disabled: index === beside.length - 1,
      onSelect: () => run({ kind: "place", item, after: beside[index + 1] ?? null }),
    },
    {
      label: "Move into",
      icon: FolderInput,
      items: [
        { label: "No other doc", disabled: doc.parentId === null, onSelect: () => moveTo(null) },
        ...homes(workspace, id).map(({ doc: home, depth }) => ({
          label: `${"   ".repeat(depth)}${home.title}`,
          icon: FileText,
          disabled: home.id === doc.parentId,
          onSelect: () => moveTo(home.id),
        })),
      ],
    },
    "separator",
    { label: "Move to Trash", icon: Trash2, keys: ["Delete"], destructive: true, onSelect: () => deleteItems(shell, [item]) },
  ];
}

/** Every doc in the order of the tree, without one of them and what is inside it. */
function homes(workspace: Pick<Workspace, "docsIn">, without: string, parent = "", depth = 0): { doc: Doc; depth: number }[] {
  return (workspace.docsIn.get(parent) ?? [])
    .filter((doc) => doc.id !== without)
    .flatMap((doc) => [{ doc, depth }, ...homes(workspace, without, doc.id, depth + 1)]);
}
