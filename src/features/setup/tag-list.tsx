import { Hash, Trash2 } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { deleteItems } from "@/features/places/delete-items";
import { useShell } from "@/features/shell/shell-context";
import { NameField } from "./name-field";

/** Every tag, to rename or remove. New ones are made where they are used. */
export function TagList() {
  const shell = useShell();
  const { tags } = shell.workspace.structure;
  const used = new Map<string, number>();
  for (const task of shell.workspace.tasks) for (const tag of task.tags) used.set(tag, (used.get(tag) ?? 0) + 1);

  if (tags.length === 0) return <p className="text-muted-foreground">No tags yet. Press T on a task to add the first one.</p>;
  return (
    <ul className="border-t">
      {tags.map((tag) => {
        const count = used.get(tag.id) ?? 0;
        return (
          <li key={tag.id} className="flex min-h-11 items-center gap-1 border-b py-1 pl-2">
            <Hash aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
            <NameField item={{ kind: "tag", id: tag.id }} name={tag.name} label={`Name of the tag ${tag.name}`} />
            <span className="shrink-0 px-2 text-meta text-muted-foreground tabular-nums">
              {count} {count === 1 ? "task" : "tasks"}
            </span>
            <IconButton
              icon={Trash2}
              size="sm"
              label={`Move the tag ${tag.name} to Trash`}
              onClick={() => deleteItems(shell, [{ kind: "tag", id: tag.id }])}
            />
          </li>
        );
      })}
    </ul>
  );
}
