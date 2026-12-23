import { Filter, SlidersHorizontal, X } from "lucide-react";
import { useMemo } from "react";
import type { Layout } from "@/api";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Popover } from "@/components/ui/popover";
import type { Scope } from "@/features/data/workspace";
import type { ProjectView } from "@/features/project/views";
import { useWorkspace } from "@/features/shell/shell-context";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/cn";
import { DisplayPanel } from "./display-panel";
import { FilterPanel } from "./filter-panel";
import { describeFilter } from "./filter-text";
import { propertiesOf } from "./properties";
import { SavedViews } from "./saved-views";
import { useView } from "./use-view";

type ViewToolsProps = {
  scope: Scope;
  layout: Layout;
  /** The filter panel is open. The F key opens it too. */
  filtering: boolean;
  onFiltering: (open: boolean) => void;
  /** A saved view can be in the other layout. */
  onShow: (view: ProjectView) => void;
};

/** Filters, display options and saved views, next to the title of a place. */
export function ViewTools({ scope, layout, filtering, onFiltering, onShow }: ViewToolsProps) {
  const workspace = useWorkspace();
  const today = useToday();
  const { config, change, saved } = useView(scope, layout);
  const properties = useMemo(() => propertiesOf(workspace, scope), [workspace, scope]);
  const { filters } = config;

  return (
    <>
      <div className="flex gap-1.5">
        <Popover
          label="Filters"
          align="end"
          open={filtering}
          onOpenChange={onFiltering}
          trigger={
            <IconButton
              icon={Filter}
              variant="outline"
              label={filters.length > 0 ? `Filters, ${filters.length} on` : "Filter"}
              keys={["F"]}
              className={cn(filters.length > 0 && "bg-accent")}
            />
          }
        >
          <FilterPanel filters={filters} properties={properties} onChange={(next) => change({ filters: next })} />
        </Popover>
        <Popover
          label="Display"
          align="end"
          trigger={<IconButton icon={SlidersHorizontal} variant="outline" label="Display" />}
        >
          <DisplayPanel config={config} properties={properties} mustGroup={layout === "board"} onChange={change} />
        </Popover>
        <SavedViews scope={scope} layout={layout} config={config} saved={saved} onShow={onShow} />
      </div>
      {filters.length > 0 && (
        <ul aria-label="Filters" className="order-last flex basis-full flex-wrap gap-1.5">
          {filters.map((filter, index) => {
            const property = properties.find((candidate) => candidate.by === filter.by);
            const text = property ? describeFilter(filter, property, today) : "Something that was deleted";
            return (
              <li key={index} className="flex max-w-full items-center rounded-md border bg-muted pl-2.5 text-meta">
                <span className="truncate">{text}</span>
                <IconButton
                  icon={X}
                  size="sm"
                  label={`Remove ${text}`}
                  onClick={() => change({ filters: filters.filter((other) => other !== filter) })}
                />
              </li>
            );
          })}
          <li>
            <Button size="sm" variant="ghost" onClick={() => change({ filters: [] })}>
              Clear all
            </Button>
          </li>
        </ul>
      )}
    </>
  );
}
