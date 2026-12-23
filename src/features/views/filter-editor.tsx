import { useState } from "react";
import { ToggleGroup } from "radix-ui";
import type { Filter, FilterTest } from "@/api";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { OptionList } from "@/components/ui/option-list";
import { parseDuration, formatDuration } from "@/lib/duration";
import { parseNumber } from "@/lib/number";
import { testNames, type ViewProperty } from "./properties";

type FilterEditorProps = {
  filter: Filter;
  property: ViewProperty;
  onChange: (patch: Partial<Filter>) => void;
  onDone: () => void;
};

/** How one property has to be. */
export function FilterEditor({ filter, property, onChange, onDone }: FilterEditorProps) {
  const { test, values } = filter;
  const needsValue = test !== "empty" && test !== "notEmpty";
  return (
    <div className="w-80 max-w-full **:[[cmdk-root]]:w-full">
      <div className="grid gap-2 border-b p-3">
        <h3 className="font-medium">{property.name}</h3>
        <ToggleGroup.Root
          type="single"
          aria-label={`How ${property.name} has to be`}
          value={test}
          onValueChange={(next) => next && onChange({ test: next as FilterTest })}
          className="flex flex-wrap gap-1"
        >
          {Object.entries(testNames[property.kind]).map(([value, label]) => (
            <ToggleGroup.Item
              key={value}
              value={value}
              className="press h-7 rounded-md border border-transparent px-2.5 text-meta text-muted-foreground transition-colors duration-150 hover:text-foreground data-[state=on]:border-border data-[state=on]:bg-muted data-[state=on]:text-foreground"
            >
              {label}
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </div>
      {needsValue && property.kind === "choice" && (
        <OptionList
          multiple
          label={property.name}
          placeholder="Choose one or more"
          options={property.options ?? []}
          selected={values}
          onSelect={(value) =>
            onChange({ values: values.includes(value) ? values.filter((other) => other !== value) : [...values, value] })
          }
        />
      )}
      {needsValue && property.kind === "date" && (
        <div>
          <Button
            size="sm"
            aria-pressed={values[0] === "today"}
            className="mx-3 mt-3 aria-pressed:bg-accent"
            onClick={() => {
              onChange({ values: ["today"] });
              onDone();
            }}
          >
            Always the current day
          </Button>
          <DatePicker
            label={property.name}
            value={values[0] && values[0] !== "today" ? values[0] : null}
            onChange={(day) => {
              onChange({ values: day ? [day] : [] });
              onDone();
            }}
          />
        </div>
      )}
      {needsValue && (property.kind === "text" || property.kind === "number") && (
        <ValueField property={property} value={values[0] ?? ""} onSave={(value) => (onChange({ values: value ? [value] : [] }), onDone())} />
      )}
    </div>
  );
}

type ValueFieldProps = { property: ViewProperty; value: string; onSave: (value: string) => void };

function ValueField({ property, value, onSave }: ValueFieldProps) {
  const time = property.by === "estimate";
  const [text, setText] = useState(time && value ? formatDuration(Number(value)) : value);
  const [wrong, setWrong] = useState(false);
  return (
    <form
      className="grid w-72 max-w-full gap-1.5 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (property.kind === "text" || text.trim() === "") return onSave(text.trim());
        const read = time ? parseDuration(text) : parseNumber(text);
        if (read === null) setWrong(true);
        else onSave(String(read));
      }}
    >
      <div className="flex gap-2">
        <input
          autoFocus
          aria-label={`Value for ${property.name}`}
          aria-invalid={wrong || undefined}
          placeholder={time ? "1h 30m" : property.kind === "text" ? "Text to look for" : "100"}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setWrong(false);
          }}
          className="h-8.5 min-w-0 flex-1 rounded-md border border-input bg-background px-3 placeholder:text-muted-foreground aria-invalid:border-destructive"
        />
        <Button type="submit">Apply</Button>
      </div>
      {wrong && (
        <p role="alert" className="text-meta text-destructive">
          {time ? "Write a time such as 45m or 1h 30m." : "Write a number, such as 1250 or 12.5."}
        </p>
      )}
    </form>
  );
}
