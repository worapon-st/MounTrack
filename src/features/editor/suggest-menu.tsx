import { FilePlus2 } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { pathOf, type Workspace } from "@/features/data/workspace";
import { TargetIcon } from "@/features/tabs/targets";
import { cn } from "@/lib/cn";
import type { LinkTarget } from "@/lib/links";
import { best, ranker } from "@/lib/rank";
import { blocks, type Block } from "./blocks";
import type { Suggestion } from "./suggest";

export type Choice = { key: string; name: string; hint?: string; icon: ReactNode } & (
  | { block: Block }
  | { target: LinkTarget }
  | { newDoc: string }
);

const small = "size-4 shrink-0 stroke-[1.75] text-muted-foreground";

/** What fits what is typed after `/` or `[[`. */
export function choicesFor(suggestion: Suggestion, workspace: Workspace): Choice[] {
  const { kind, query } = suggestion;
  const rank = ranker(query);
  if (kind === "block") {
    const fitting = query === "" ? blocks : best(blocks, ({ name, also }) => Math.max(rank(name), rank(also) * 0.8), 8).map(({ item }) => item);
    return fitting.map((block) => ({ key: block.id, name: block.name, icon: <block.icon aria-hidden className={small} />, block }));
  }
  const items = [
    ...workspace.structure.docs.map(({ id, title }) => ({ kind: "doc" as const, id, title, weight: 1.05 })),
    ...workspace.tasks.map(({ id, title }) => ({ kind: "task" as const, id, title, weight: 1 })),
  ];
  const found = query.trim() === "" ? items.slice(0, 8) : best(items, ({ title, weight }) => rank(title) * weight, 8).map(({ item }) => item);
  const typed = query.trim();
  const taken = workspace.structure.docs.some((doc) => doc.title.toLowerCase() === typed.toLowerCase());
  return [
    ...found.map(({ kind, id, title }) => ({
      key: id,
      name: title,
      hint: kind === "doc" ? "Doc" : (pathOf(workspace, { kind, id }).at(-1)?.name ?? ""),
      icon: <TargetIcon target={{ kind, id }} workspace={workspace} className="size-4 text-muted-foreground" />,
      target: { kind, id, label: title },
    })),
    ...(typed !== "" && !taken
      ? [{ key: "new", name: `Create doc “${typed}”`, icon: <FilePlus2 aria-hidden className={small} />, newDoc: typed }]
      : []),
  ];
}

type SuggestMenuProps = {
  id: string;
  label: string;
  choices: Choice[];
  active: number;
  onHover: (index: number) => void;
  onChoose: (choice: Choice) => void;
};

/** The text keeps the focus, so the menu says which line is active and nothing more. */
export function SuggestMenu({ id, label, choices, active, onHover, onChoose }: SuggestMenuProps) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <ul ref={list} id={id} role="listbox" aria-label={label} className="scroll-quiet max-h-80 w-72 overflow-y-auto p-1.5">
      {choices.map((choice, index) => (
        <li
          key={choice.key}
          id={`${id}-${index}`}
          role="option"
          aria-selected={index === active}
          onMouseMove={() => index !== active && onHover(index)}
          onClick={() => onChoose(choice)}
          className={cn("flex h-8.5 items-center gap-2.5 rounded-md px-2.5 select-none", index === active && "bg-accent")}
        >
          {choice.icon}
          <span className="min-w-0 flex-1 truncate">{choice.name}</span>
          {choice.hint && <span className="max-w-2/5 truncate text-meta text-muted-foreground">{choice.hint}</span>}
        </li>
      ))}
      {choices.length === 0 && (
        <li role="option" aria-selected={false} aria-disabled className="px-2.5 py-1.5 text-muted-foreground">
          Nothing matches.
        </li>
      )}
    </ul>
  );
}
