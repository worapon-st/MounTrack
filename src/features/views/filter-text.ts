import type { Filter } from "@/api";
import { formatDue } from "@/lib/calendar";
import { formatDuration } from "@/lib/duration";
import { testNames, type ViewProperty } from "./properties";

/** Priority is Urgent or High */
export function describeFilter({ test, values }: Filter, property: ViewProperty, today: string): string {
  const name = `${property.name} ${testNames[property.kind][test] ?? ""}`;
  if (test === "empty" || test === "notEmpty") return name;
  const shown = values.map((value) => valueText(value, property, today)).filter((value) => value !== "");
  if (shown.length === 0) return `${name} …`;
  return `${name} ${shown.length > 3 ? `one of ${shown.length}` : shown.join(" or ")}`;
}

function valueText(value: string, { kind, options = [], by }: ViewProperty, today: string): string {
  if (kind === "choice") return options.find((option) => option.value === value)?.label ?? "";
  if (kind === "date") return value === "today" ? "today" : formatDue(value, today);
  if (by === "estimate") return formatDuration(Number(value));
  return kind === "text" ? `“${value}”` : value;
}
