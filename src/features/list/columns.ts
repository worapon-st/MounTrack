import type { ViewProperty } from "@/features/views/properties";

const widths: Record<string, number> = {
  priority: 84,
  status: 132,
  due: 148,
  start: 128,
  estimate: 92,
  tracked: 144,
  left: 116,
  steps: 84,
  tags: 184,
  list: 148,
  created: 132,
  updated: 132,
};

export function widthOf({ by, kind, field }: ViewProperty): number {
  if (!field) return widths[by] ?? 132;
  if (field.type === "checkbox") return 104;
  return kind === "number" || kind === "date" ? 128 : 172;
}

/** Room for a checkbox, the status, a title that can be read and the padding. */
const TITLE = 330;

/** The columns that fit, in order. The rest come back when there is room. */
export function fitting(properties: ViewProperty[], width: number): ViewProperty[] {
  let left = width - TITLE;
  const last = properties.findIndex((property) => (left -= widthOf(property)) < 0);
  return last < 0 ? properties : properties.slice(0, last);
}
