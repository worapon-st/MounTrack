import type { ItemRef } from "@/api";
import { useShell } from "@/features/shell/shell-context";
import { showNote } from "@/features/chat/show-note";
import { TargetIcon, isItem } from "@/features/tabs/targets";
import type { LinkTarget } from "@/lib/links";
import { nameOf } from "./describe";

/** Opens a task, a doc, a place or a note. */
export function useOpenItem() {
  const shell = useShell();
  return ({ kind, id }: ItemRef) => {
    if (kind === "message") showNote(shell, id);
    else if (kind === "task" || kind === "doc" || kind === "list" || kind === "folder" || kind === "space" || kind === "tag") shell.open({ kind, id });
  };
}

/** A link inside what the agent wrote. One to something that is gone is only its name. */
export function ItemLink({ target }: { target: LinkTarget }) {
  const { workspace } = useShell();
  const open = useOpenItem();
  if (!workspace[target.kind].has(target.id)) return target.label;
  return (
    // Not a button, because a button never breaks over two lines.
    <span
      role="link"
      tabIndex={0}
      onClick={() => open(target)}
      onKeyDown={(event) => event.key === "Enter" && open(target)}
      className="cursor-pointer rounded-sm underline decoration-muted-foreground underline-offset-4 hover:decoration-current"
    >
      {nameOf(target, workspace)}
    </span>
  );
}

/** One thing it read, on a line of its own. */
export function ItemRow({ item }: { item: ItemRef }) {
  const { workspace } = useShell();
  const open = useOpenItem();
  const target = { kind: item.kind, id: item.id } as Parameters<typeof TargetIcon>[0]["target"];
  return (
    <button type="button" onClick={() => open(item)} title={nameOf(item, workspace)} className="flex min-h-7 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left hover:bg-accent">
      {item.kind === "message" ? <TargetIcon target={{ kind: "chat" }} workspace={workspace} className="size-3.5" /> : isItem(target) && <TargetIcon target={target} workspace={workspace} className="size-3.5" />}
      <span className="truncate first-letter:uppercase">{nameOf(item, workspace)}</span>
    </button>
  );
}
