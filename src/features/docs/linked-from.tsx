import { useQuery } from "@tanstack/react-query";
import type { Backlink, ItemRef } from "@/api";
import { useShown } from "@/components/ui/use-shown";
import { backlinksQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { existsIn, TargetIcon, type ItemTarget } from "@/features/tabs/targets";

export const useBacklinks = (item: ItemRef): Backlink[] | undefined => {
  const { workspace } = useShell();
  return useQuery(backlinksQuery(item)).data?.filter(({ from }) => existsIn(workspace, from as ItemTarget));
};

export const linkCount = (count: number) => (count === 0 ? "Nothing links here" : count === 1 ? "1 item links here" : `${count} items link here`);

/** The tasks and docs that link to an item, each with the line that does. */
export function LinkedFrom({ links }: { links: Backlink[] }) {
  const { workspace, open } = useShell();
  const { limit, more } = useShown(links.length, 20);
  return (
    <>
      <ul className="-mx-2">
        {links.slice(0, limit).map(({ from, title, text }) => (
          <li key={from.id}>
            <button
              type="button"
              onClick={() => open(from as ItemTarget)}
              className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-md px-2 py-2 text-left -outline-offset-2 hover:bg-foreground/5"
            >
              <TargetIcon target={from as ItemTarget} workspace={workspace} />
              <span className="truncate font-medium">{title}</span>
              {text && <span className="col-start-2 line-clamp-2 text-meta text-muted-foreground">{text}</span>}
            </button>
          </li>
        ))}
      </ul>
      {more}
    </>
  );
}
