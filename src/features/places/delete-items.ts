import type { ItemRef } from "@/api";
import { toast } from "@/components/ui/toast";
import { kindNames } from "@/features/data/writer";
import { listsIn, type Workspace } from "@/features/data/workspace";
import type { Shell } from "@/features/shell/shell-context";
import { closeWhere, tabKey } from "@/features/tabs/tabs";

/** Moves items to the Trash, closes their tabs and offers to take it back. */
export function deleteItems({ workspace, run, undo, changeTabs }: Shell, items: ItemRef[]) {
  const [first] = items;
  if (!first) return;
  const gone = new Set(items.flatMap((item) => contentsOf(workspace, item)));
  const name = nameOf(workspace, first);
  run({ kind: "delete", items });
  changeTabs((open) => (open.tabs.some((tab) => gone.has(tabKey(tab))) ? closeWhere(open, (tab) => gone.has(tabKey(tab))) : open));
  toast({
    message: `Moved ${items.length > 1 ? `${items.length} ${kindNames[first.kind][1]}` : `“${name}”`} to the Trash.`,
    action: { label: "Undo", onSelect: undo },
  });
}

export function nameOf(workspace: Workspace, { kind, id }: ItemRef): string {
  if (kind === "task" || kind === "doc") return workspace[kind].get(id)?.title ?? "";
  if (kind === "space" || kind === "folder" || kind === "list" || kind === "status" || kind === "tag" || kind === "field") {
    return workspace[kind].get(id)?.name ?? "";
  }
  const { views, resources, fields } = workspace.structure;
  return [...views, ...resources, ...fields.flatMap((field) => field.options)].find((item) => item.id === id)?.name ?? "";
}

/** The tab keys of an item and of everything inside it. */
function contentsOf(workspace: Workspace, item: ItemRef): string[] {
  const { kind, id } = item;
  const own = `${kind}:${id}`;
  if (kind === "task") return [own, ...(workspace.subtasks.get(id) ?? []).map((task) => `task:${task.id}`)];
  if (kind === "doc") return [own, ...(workspace.docsIn.get(id) ?? []).flatMap((doc) => contentsOf(workspace, { kind, id: doc.id }))];
  if (kind !== "space" && kind !== "folder" && kind !== "list") return [];
  const lists = new Set(listsIn(workspace, { kind, id }).map((list) => list.id));
  const folders = kind === "space" ? workspace.structure.folders.filter((folder) => folder.spaceId === id) : [];
  return [
    own,
    ...folders.map((folder) => `folder:${folder.id}`),
    ...[...lists].map((list) => `list:${list}`),
    ...workspace.tasks.filter((task) => lists.has(task.listId)).map((task) => `task:${task.id}`),
  ];
}
