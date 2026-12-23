import { useQuery } from "@tanstack/react-query";
import { StickyNote } from "lucide-react";
import type { Backlink, ItemRef } from "@/api";
import { useShown } from "@/components/ui/use-shown";
import { backlinksQuery } from "@/features/data/queries";
import { showNote } from "@/features/chat/show-note";
import { useShell } from "@/features/shell/shell-context";
import { existsIn, TargetIcon, type ItemTarget } from "@/features/tabs/targets";

export const useBacklinks = (item: ItemRef): Backlink[] | undefined => {
  const { workspace } = useShell();
  return useQuery(backlinksQuery(item)).data?.filter(({ from }) => from.kind === "message" || existsIn(workspace, from as ItemTarget));
};

export const linkCount = (count: number) => (count === 0 ? "Nothing links here" : count === 1 ? "1 item links here" : `${count} items link here`);

/** The tasks and docs that link to an item, each with the line that does, and the notes that became it. */
export function LinkedFrom({ links }: { links: Backlink[] }) {
  const shell = useShell();
  const { workspace, open } = shell;
  const { limit, more } = useShown(links.length, 20);
  return (
    <>
      <ul className="-mx-2">
        {links.slice(0, limit).map(({ from, title, text }) => (
          <li key={from.id}>
            <button
              type="button"
              onClick={() => (from.kind === "message" ? showNote(shell, from.id) : open(from as ItemTarget))}
              className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-md px-2 py-2 text-left -outline-offset-2 hover:bg-foreground/5"
            >
              {from.kind === "message" ? (
                <StickyNote aria-hidden className="size-4 stroke-[1.75]" />
              ) : (
                <TargetIcon target={from as ItemTarget} workspace={workspace} />
              )}
              <span className="truncate font-medium">{from.kind === "message" ? "Note" : title}</span>
              {text && <span className="col-start-2 line-clamp-2 text-meta text-muted-foreground">{text}</span>}
            </button>
          </li>
        ))}
      </ul>
      {more}
    </>
  );
}
