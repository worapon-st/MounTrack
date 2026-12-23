import { Eye, EyeOff, FileText, Layers, StickyNote } from "lucide-react";
import type { ReactNode } from "react";
import type { AiScope, ItemRef } from "@/api";
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/ui/popover";
import { useShell } from "@/features/shell/shell-context";
import { TargetIcon, type ItemTarget } from "@/features/tabs/targets";
import { cn } from "@/lib/cn";
import { nameOf } from "./describe";
import { labelOfScope, useHere, useScope } from "./here";
import { setPanel, usePanel } from "./panel-store";

const icon = "size-4 shrink-0 stroke-[1.75]";
const same = (a: ItemRef, b: ItemRef) => a.kind === b.kind && a.id === b.id;

/** What the agent can look at, each with an eye to open or close. */
export function ScopeList() {
  const { workspace } = useShell();
  const scope = useScope();
  const here = useHere();
  const { spaces } = workspace.structure;
  const change = (patch: Partial<AiScope>) => setPanel({ scope: { ...scope, ...patch } });
  const has = (item: ItemRef) => scope.items.some((other) => same(other, item));
  const toggle = (item: ItemRef) => change({ items: has(item) ? scope.items.filter((other) => !same(other, item)) : [...scope.items, item] });

  // What is open, and whatever else was chosen that is not a whole space.
  const single = [...(here.item ? [here.item] : []), ...(here.place && here.place.kind !== "space" ? [here.place] : []), ...scope.items].filter(
    (item, index, all) => item.kind !== "space" && all.findIndex((other) => same(other, item)) === index,
  );
  /** All spaces together are the same as every project, also the ones I make later. */
  const setSpaces = (ids: string[]) => {
    const rest = scope.items.filter(({ kind }) => kind !== "space");
    const all = ids.length === spaces.length;
    change({ projects: all, items: all ? rest : [...rest, ...ids.map((id) => ({ kind: "space" as const, id }))] });
  };
  const seenSpaces = spaces.filter(({ id }) => scope.projects || has({ kind: "space", id })).map(({ id }) => id);

  return (
    <ul className="grid grid-cols-1">
      {single.map((item) => (
        <Sight
          key={`${item.kind} ${item.id}`}
          icon={<TargetIcon target={{ kind: item.kind, id: item.id } as ItemTarget} workspace={workspace} />}
          name={here.item && same(item, here.item) ? (item.kind === "task" ? "This task" : "This doc") : nameOf(item, workspace)}
          on={has(item)}
          onToggle={() => toggle(item)}
        />
      ))}
      {spaces.map(({ id, name }) => (
        <Sight
          key={id}
          icon={<Layers aria-hidden className={icon} />}
          name={name}
          on={seenSpaces.includes(id)}
          onToggle={() => setSpaces(seenSpaces.includes(id) ? seenSpaces.filter((other) => other !== id) : [...seenSpaces, id])}
        />
      ))}
      <Sight icon={<FileText aria-hidden className={icon} />} name="All docs" on={scope.docs} onToggle={() => change({ docs: !scope.docs })} />
      <Sight icon={<StickyNote aria-hidden className={icon} />} name="Notes" on={scope.notes} onToggle={() => change({ notes: !scope.notes })} />
    </ul>
  );
}

function Sight({ icon, name, on, onToggle }: { icon: ReactNode; name: string; on: boolean; onToggle: () => void }) {
  const State = on ? Eye : EyeOff;
  return (
    <li>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`Can see ${name}`}
        title={name}
        onClick={onToggle}
        className={cn("flex h-8.5 w-full min-w-0 items-center gap-2.5 rounded-md px-2.5 text-left hover:bg-accent", !on && "text-muted-foreground")}
      >
        {icon}
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <State aria-hidden className={cn("size-4 shrink-0 stroke-[1.75]", !on && "opacity-70")} />
      </button>
    </li>
  );
}

/** Says what it can see, and opens the list to change that. */
export function ScopePicker() {
  const { workspace } = useShell();
  const label = labelOfScope(useScope(), useHere(), workspace);
  const { scope } = usePanel();
  return (
    <Popover
      label="What the agent can see"
      align="end"
      trigger={
        <button
          type="button"
          aria-label={`It can see: ${label}`}
          title={`It can see: ${label}`}
          className="press inline-flex h-7 max-w-40 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-meta text-muted-foreground hover:bg-accent hover:text-foreground data-[state=open]:bg-accent"
        >
          <Eye aria-hidden className="size-4 shrink-0 stroke-[1.75]" />
          <span className="truncate">{label}</span>
        </button>
      }
    >
      <div className="grid w-72 grid-cols-1 gap-1 p-2">
        <h3 className="px-2.5 pt-1.5 font-medium">It can see</h3>
        <ScopeList />
        <div className="grid justify-items-start gap-1.5 border-t px-2.5 pt-2 pb-1 text-meta text-muted-foreground">
          <p>It reads nothing else, and it can never delete anything.</p>
          {scope && (
            <Button size="sm" onClick={() => setPanel({ scope: null })}>
              Follow what is open
            </Button>
          )}
        </div>
      </div>
    </Popover>
  );
}
