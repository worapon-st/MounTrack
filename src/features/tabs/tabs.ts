import type { OpenTabs, TabTarget } from "@/api";

/** A tab is identified by what it shows, so each item is open at most once. */
export function tabKey(target: TabTarget): string {
  return target.kind === "space" ? `space:${target.id}` : target.kind;
}

/** Something is always open. With nothing else, that is Today. */
export function withDefault(open: OpenTabs): OpenTabs {
  return open.tabs.length > 0 ? open : { tabs: [{ kind: "today" }], active: 0 };
}

export function activeTarget({ tabs, active }: OpenTabs): TabTarget {
  return tabs[active] ?? { kind: "today" };
}

/** Goes to the tab that shows `target`, opening one at the end if needed. */
export function openTab(open: OpenTabs, target: TabTarget): OpenTabs {
  const index = open.tabs.findIndex((tab) => tabKey(tab) === tabKey(target));
  if (index >= 0) return { ...open, active: index };
  return { tabs: [...open.tabs, target], active: open.tabs.length };
}

/** Closing the active tab moves to its right neighbour, or left at the end. */
export function closeTab({ tabs, active }: OpenTabs, index: number): OpenTabs {
  const rest = tabs.filter((_, position) => position !== index);
  const next = index < active ? active - 1 : Math.min(active, rest.length - 1);
  return withDefault({ tabs: rest, active: next });
}

export function stepTab({ tabs, active }: OpenTabs, by: 1 | -1): OpenTabs {
  return { tabs, active: (active + by + tabs.length) % tabs.length };
}
