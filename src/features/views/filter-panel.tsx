import { Plus, X } from "lucide-react";
import { useState } from "react";
import type { Filter, FilterTest } from "@/api";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { OptionList } from "@/components/ui/option-list";
import { useToday } from "@/lib/use-today";
import { FilterEditor } from "./filter-editor";
import { describeFilter } from "./filter-text";
import type { ViewProperty } from "./properties";

type FilterPanelProps = { filters: Filter[]; properties: ViewProperty[]; onChange: (filters: Filter[]) => void };

const firstTest: Record<ViewProperty["kind"], FilterTest> = { choice: "is", date: "before", number: "greater", text: "contains" };

/** The filters of a view. With none it asks at once what to filter by. */
export function FilterPanel({ filters, properties, onChange }: FilterPanelProps) {
  const today = useToday();
  const [step, setStep] = useState<number | "list" | "add">(filters.length > 0 ? "list" : "add");
  // The filter just added. It is edited at once, before it comes back in `filters`, so no letter is lost.
  const [added, setAdded] = useState<Filter | null>(null);
  const property = (by: string) => properties.find((candidate) => candidate.by === by);

  if (step === "add") {
    return (
      <OptionList
        label="Filter by"
        placeholder="Filter by"
        options={properties.map(({ by, name }) => ({ value: by, label: name }))}
        selected={[]}
        onSelect={(by) => {
          const filter: Filter = { by, test: firstTest[property(by)?.kind ?? "choice"], values: [] };
          onChange([...filters, filter]);
          setAdded(filter);
          setStep(filters.length);
        }}
      />
    );
  }
  const at = typeof step === "number" ? step : -1;
  const editing = at >= 0 ? (filters[at] ?? added) : null;
  const edited = editing && property(editing.by);
  if (editing && edited) {
    return (
      <FilterEditor
        filter={editing}
        property={edited}
        onChange={(patch) => onChange([...filters.slice(0, at), { ...editing, ...patch }, ...filters.slice(at + 1)])}
        onDone={() => setStep("list")}
      />
    );
  }
  return (
    <div className="grid w-80 max-w-full gap-1.5 p-3">
      {filters.map((filter, index) => {
        const of = property(filter.by);
        const text = of ? describeFilter(filter, of, today) : "Something that was deleted";
        return (
          <div key={index} className="flex items-center gap-1">
            <Button autoFocus={index === 0} className="min-w-0 flex-1 justify-start font-normal" onClick={() => setStep(index)}>
              <span className="truncate">{text}</span>
            </Button>
            <IconButton icon={X} label={`Remove ${text}`} onClick={() => onChange(filters.filter((other) => other !== filter))} />
          </div>
        );
      })}
      <div className="flex justify-between pt-1">
        <Button size="sm" variant="ghost" onClick={() => setStep("add")}>
          <Plus /> Add filter
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onChange([])}>
          Clear all
        </Button>
      </div>
    </div>
  );
}
