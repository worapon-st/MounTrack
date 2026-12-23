import type { AiScope, ItemRef } from "@/api";
import type { Scope, Workspace } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { activeTarget } from "@/features/tabs/tabs";
import { usePanel } from "./panel-store";

/** What is on screen, which is what “this” means in a request. */
export interface Here {
  /** The task or doc that is open. */
  item: ItemRef | null;
  /** The space, folder or list that is open. */
  place: Scope | null;
}

const everything: AiScope = { items: [], projects: true, docs: true, notes: true };

export function useHere(): Here {
  const { workspace, tabs, settings } = useShell();
  const { beside } = usePanel();
  const active = activeTarget(tabs);
  // Docs without an id shows the one I had open last.
  const last = settings.lastView["docs"];
  const target = active.kind === "docs" && last ? { kind: "doc" as const, id: last } : active;
  const place = target.kind === "space" || target.kind === "folder" || target.kind === "list" ? { kind: target.kind, id: target.id } : null;
  const item: ItemRef | null =
    beside && workspace.task.has(beside)
      ? { kind: "task", id: beside }
      : (target.kind === "task" && workspace.task.has(target.id)) || (target.kind === "doc" && workspace.doc.has(target.id))
        ? { kind: target.kind, id: target.id }
        : null;
  return { item, place: place && workspace[place.kind].has(place.id) ? place : null };
}

/** What it can see when I did not choose: what is open, and what belongs to it. */
export function defaultScope({ item, place }: Here, workspace: Workspace): AiScope {
  if (item?.kind === "task") {
    const list = workspace.task.get(item.id)?.listId;
    return { items: [item, ...(list ? [{ kind: "list" as const, id: list }] : [])], projects: false, docs: true, notes: false };
  }
  if (item) return { items: [item], projects: true, docs: false, notes: false };
  if (place) return { items: [place], projects: false, docs: true, notes: false };
  return everything;
}

/** What I chose, or what fits with what is on screen. */
export function useScope(): AiScope {
  const { workspace } = useShell();
  const here = useHere();
  const { scope } = usePanel();
  return scope ?? defaultScope(here, workspace);
}

/** A few words for next to the eye. */
export function labelOfScope(scope: AiScope, { item }: Here, workspace: Workspace): string {
  const { items, projects, docs, notes } = scope;
  if (projects && docs && notes) return "Everything";
  const [first] = items;
  if (first) {
    if (first.id === item?.id) return first.kind === "task" ? "This task" : "This doc";
    if (first.kind === "task") return items.length === 1 ? "1 task" : `${items.filter(({ kind }) => kind === "task").length} tasks`;
    if (first.kind === "doc") return workspace.doc.get(first.id)?.title ?? "A deleted doc";
    if (first.kind === "space" || first.kind === "folder" || first.kind === "list") {
      const name = workspace[first.kind].get(first.id)?.name ?? "A deleted place";
      return items.length === 1 ? name : `${name} and ${items.length - 1} more`;
    }
  }
  return [projects && "Projects", docs && "Docs", notes && "Notes"].filter(Boolean).join(", ") || "Nothing";
}
