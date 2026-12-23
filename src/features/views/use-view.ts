import type { Layout, SavedView, ViewConfig } from "@/api";
import type { Scope } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";

const show = ["priority", "due", "steps", "tags"];
const forList: ViewConfig = { filters: [], sort: null, group: "status", show };
const forMore: ViewConfig = { ...forList, show: [...show, "list"] };
// A calendar has no groups, and the day says when it is due.
const forCalendar: ViewConfig = { filters: [], sort: null, group: null, show: ["priority", "steps", "estimate"] };
// On a timeline the bar says when.
const forTimeline: ViewConfig = { filters: [], sort: null, group: null, show: ["estimate"] };

/** What a view shows until I change it. Always the same object, so nothing is arranged again for it. */
export function defaultConfig(scope: Scope, layout: Layout) {
  if (layout === "calendar") return forCalendar;
  if (layout === "timeline") return forTimeline;
  return scope.kind === "list" ? forList : forMore;
}

export interface View {
  config: ViewConfig;
  change: (patch: Partial<ViewConfig>) => void;
  /** The views of this place that have a name, in every layout. */
  saved: SavedView[];
}

/** How a place is filtered, sorted, grouped and shown. Every change is kept. */
export function useView(scope: Scope, layout: Layout): View {
  const { workspace, run } = useShell();
  const own = workspace.structure.views.filter((view) => view.scope.kind === scope.kind && view.scope.id === scope.id);
  const config = own.find((view) => view.name === null && view.layout === layout)?.config ?? defaultConfig(scope, layout);
  return {
    config,
    change: (patch) => run({ kind: "saveView", id: null, scope, layout, config: { ...config, ...patch } }),
    saved: own.filter((view) => view.name !== null),
  };
}
