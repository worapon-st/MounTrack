import {
  ArrowDown,
  ArrowUp,
  CircleDot,
  Folder,
  FolderInput,
  FolderPlus,
  Layers,
  ListPlus,
  Pencil,
  Plus,
  SlidersHorizontal,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import type { MenuItem } from "@/components/ui/menu";
import type { Scope, Workspace } from "@/features/data/workspace";
import type { Shell } from "@/features/shell/shell-context";
import { tabKey } from "@/features/tabs/tabs";
import type { ItemTarget } from "@/features/tabs/targets";
import { deleteItems } from "./delete-items";

/** Everything that can be done to a space, a folder or a list. The sidebar and the page header share it. */
export function placeMenu(shell: Shell, place: Scope): MenuItem[] {
  const { workspace, setOverlay, run } = shell;
  const { kind, id } = place;
  const list = kind === "list" ? workspace.list.get(id) : undefined;
  const folder = kind === "folder" ? workspace.folder.get(id) : undefined;
  const spaceId = list?.spaceId ?? folder?.spaceId ?? id;
  const beside = siblings(workspace, place);
  const index = beside.indexOf(id);

  const items: (MenuItem | false)[] = [
    kind === "list" && { label: "New task", icon: Plus, onSelect: () => setOverlay({ kind: "newTask", listId: id }) },
    kind !== "list" && {
      label: "New list",
      icon: ListPlus,
      onSelect: () => setOverlay({ kind: "newList", spaceId, folderId: folder?.id ?? null }),
    },
    kind === "space" && { label: "New folder", icon: FolderPlus, onSelect: () => setOverlay({ kind: "newFolder", spaceId }) },
    "separator",
    { label: "Rename", icon: Pencil, keys: ["F2"], onSelect: () => setOverlay({ kind: "rename", item: place }) },
    favouriteItem(shell, place),
    { label: "Move up", icon: ArrowUp, disabled: index <= 0, onSelect: () => run({ kind: "place", item: place, after: beside[index - 2] ?? null }) },
    {
      label: "Move down",
      icon: ArrowDown,
      disabled: index < 0 || index === beside.length - 1,
      onSelect: () => run({ kind: "place", item: place, after: beside[index + 1] ?? null }),
    },
    list !== undefined && {
      label: "Move to",
      icon: FolderInput,
      items: homes(workspace).map(({ spaceId, folderId, name }) => ({
        label: name,
        icon: folderId ? Folder : Layers,
        disabled: list.spaceId === spaceId && list.folderId === folderId,
        onSelect: () => run({ kind: "moveList", id, spaceId, folderId }),
      })),
    },
    kind !== "folder" && "separator",
    kind !== "folder" && { label: "Statuses", icon: CircleDot, onSelect: () => setOverlay({ kind: "statuses", owner: place }) },
    kind !== "folder" && { label: "Custom fields", icon: SlidersHorizontal, onSelect: () => setOverlay({ kind: "fields", owner: place }) },
    "separator",
    { label: "Move to Trash", icon: Trash2, keys: ["Delete"], destructive: true, onSelect: () => deleteItems(shell, [place]) },
  ];
  return items.filter((item) => item !== false);
}

/** Adds the item to the sidebar's favourites, or takes it out. */
export function favouriteItem(shell: Shell, target: ItemTarget): MenuItem {
  const on = isFavourite(shell, target);
  return {
    label: on ? "Remove from favourites" : "Add to favourites",
    icon: on ? StarOff : Star,
    onSelect: () => toggleFavourite(shell, target),
  };
}

export const isFavourite = ({ favourites }: Shell, target: ItemTarget) =>
  favourites.some((favourite) => tabKey(favourite) === tabKey(target));

export function toggleFavourite({ changeFavourites }: Shell, target: ItemTarget) {
  changeFavourites((favourites) => {
    const others = favourites.filter((favourite) => tabKey(favourite) !== tabKey(target));
    return others.length < favourites.length ? others : [...favourites, target];
  });
}

/** Items of the same kind next to this one, in order. */
function siblings({ structure, folder, list }: Workspace, { kind, id }: Scope): string[] {
  if (kind === "space") return structure.spaces.map((space) => space.id);
  if (kind === "folder") {
    const spaceId = folder.get(id)?.spaceId;
    return structure.folders.filter((other) => other.spaceId === spaceId).map((other) => other.id);
  }
  const own = list.get(id);
  return structure.lists.filter((other) => other.spaceId === own?.spaceId && other.folderId === own.folderId).map((other) => other.id);
}

/** Every space and folder that can hold a list. */
function homes({ structure }: Workspace): { spaceId: string; folderId: string | null; name: string }[] {
  return structure.spaces.flatMap((space) => [
    { spaceId: space.id, folderId: null, name: space.name },
    ...structure.folders
      .filter((folder) => folder.spaceId === space.id)
      .map((folder) => ({ spaceId: space.id, folderId: folder.id, name: `${space.name} / ${folder.name}` })),
  ]);
}
