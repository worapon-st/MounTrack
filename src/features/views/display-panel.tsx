import { ArrowDown, ArrowUp } from "lucide-react";
import type { Layout, ViewConfig } from "@/api";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Select } from "@/components/ui/select";
import type { ViewProperty } from "./properties";

type DisplayPanelProps = {
  config: ViewConfig;
  properties: ViewProperty[];
  layout: Layout;
  onChange: (patch: Partial<ViewConfig>) => void;
};

/** How a view is grouped and sorted, and what it shows of each task. */
export function DisplayPanel({ config, properties, layout, onChange }: DisplayPanelProps) {
  const { sort, group, show } = config;
  const groups = properties.filter((property) => property.groups).map(({ by, name }) => ({ value: by, label: name }));
  // A board always has columns, and a calendar has its days.
  const mustGroup = layout === "board";
  const Direction = sort?.descending ? ArrowDown : ArrowUp;
  return (
    <div className="grid w-76 max-w-full gap-3 p-4">
      {layout !== "calendar" && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">{mustGroup ? "Columns" : "Group by"}</span>
          <Select
            autoFocus
            label={mustGroup ? "Columns" : "Group by"}
            className="w-44"
            value={group ?? ""}
            options={mustGroup ? groups : [...groups, { value: "", label: "Nothing" }]}
            onValueChange={(by) => onChange({ group: by || null })}
          />
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">Sort by</span>
        <span className="flex w-44 gap-1.5">
          <Select
            label="Sort by"
            autoFocus={layout === "calendar"}
            className="min-w-0 flex-1"
            value={sort?.by ?? ""}
            options={[{ value: "", label: layout === "timeline" ? "When it starts" : "My own order" }, ...properties.map(({ by, name }) => ({ value: by, label: name }))]}
            onValueChange={(by) => onChange({ sort: by ? { by, descending: sort?.descending ?? false } : null })}
          />
          {sort && (
            <IconButton
              variant="outline"
              icon={Direction}
              label={sort.descending ? "Last first" : "First first"}
              onClick={() => onChange({ sort: { ...sort, descending: !sort.descending } })}
            />
          )}
        </span>
      </div>
      <fieldset className="border-t pt-2">
        <legend className="sr-only">Show</legend>
        <p aria-hidden className="pt-1 text-meta text-muted-foreground">
          Show
        </p>
        <div className="grid grid-cols-2 gap-x-3">
          {properties
            .filter(({ by }) => by !== "title" && by !== group && !(layout === "timeline" && (by === "start" || by === "due")))
            .map(({ by, name }) => (
              <Checkbox
                plain
                key={by}
                label={name}
                checked={show.includes(by)}
                onCheckedChange={(on) =>
                  onChange({ show: properties.filter((other) => (other.by === by ? on : show.includes(other.by))).map((other) => other.by) })
                }
              />
            ))}
        </div>
      </fieldset>
    </div>
  );
}
