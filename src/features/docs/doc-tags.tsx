import { Hash, Plus } from "lucide-react";
import type { Doc } from "@/api";
import { Popover } from "@/components/ui/popover";
import { useShell } from "@/features/shell/shell-context";
import { TagOptions } from "@/features/tasks/options";

const chip =
  "press inline-flex h-7 max-w-full items-center gap-1.5 rounded-md px-2 text-meta text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-3.5 [&_svg]:shrink-0";

/** The tags of a doc. A tag opens everything that has it. */
export function DocTags({ doc }: { doc: Doc }) {
  const { workspace, run, open } = useShell();
  const edit = (set: "addTag" | "removeTag", to: string) => run({ kind: "editDoc", id: doc.id, edits: [{ set, to }] });
  return (
    <div className="-ml-2 flex flex-wrap items-center gap-0.5">
      {doc.tags.map((id) => (
        <button key={id} type="button" onClick={() => open({ kind: "tag", id })} className={chip}>
          <Hash aria-hidden />
          <span className="truncate">{workspace.tag.get(id)?.name}</span>
        </button>
      ))}
      <Popover
        label="Tags"
        trigger={
          <button type="button" className={chip}>
            <Plus aria-hidden /> {doc.tags.length > 0 ? "Tag" : "Add a tag"}
          </button>
        }
      >
        <TagOptions workspace={workspace} value={doc.tags} onAdd={(name) => edit("addTag", name)} onRemove={(id) => edit("removeTag", id)} />
      </Popover>
    </div>
  );
}
