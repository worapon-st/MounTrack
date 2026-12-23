import type { Filter, Task, TaskEdit, ViewConfig } from "@/api";
import { tasksIn, type Scope, type Workspace } from "@/features/data/workspace";
import { propertiesOf, type ViewProperty } from "./properties";

/** One column of a board, or one section of a list. */
export interface Group {
  /** The option it stands for, or `none`. */
  id: string;
  name: string;
  /** What it groups by, so its icon can be found. */
  by: string | null;
  tasks: Task[];
  /** What a task becomes when it is dropped or made here. */
  edits: TaskEdit[];
}

/** The tasks of a place the way a view shows them. */
export function arrange(workspace: Workspace, scope: Scope, config: ViewConfig, today: string): Group[] {
  const properties = new Map(propertiesOf(workspace, scope).map((property) => [property.by, property]));
  const tests = config.filters.flatMap((filter) => testOf(filter, properties.get(filter.by), today) ?? []);
  const tasks = tasksIn(workspace, scope).filter((task) => tests.every((test) => test(task)));

  const sortBy = config.sort && properties.get(config.sort.by);
  if (sortBy) sort(tasks, sortBy, config.sort?.descending ?? false);
  return group(tasks, properties.get(config.group ?? ""));
}

/** Null when the filter is not finished, or asks for something that is gone. It then hides nothing. */
function testOf({ test, values }: Filter, property: ViewProperty | undefined, today: string): ((task: Task) => boolean) | null {
  if (!property) return null;
  const { read, kind, options = [] } = property;
  const isEmpty = (task: Task) => {
    const value = read(task);
    return value === null || value === "" || (Array.isArray(value) && value.length === 0);
  };
  if (test === "empty") return isEmpty;
  if (test === "notEmpty") return (task) => !isEmpty(task);

  if (kind === "choice") {
    const wanted = new Set(values.filter((value) => options.some((option) => option.value === value)));
    if (wanted.size === 0) return null;
    const has = (task: Task) => (read(task) as string[]).some((value) => wanted.has(value));
    return test === "isNot" ? (task) => !has(task) : has;
  }
  const [value = ""] = values;
  if (value === "") return null;
  if (kind === "text") {
    const part = value.toLocaleLowerCase();
    return (task) => String(read(task) ?? "").toLocaleLowerCase().includes(part);
  }
  const wanted = kind === "number" ? Number(value) : value === "today" ? today : value;
  return (task) => {
    const own = read(task) as string | number | null;
    if (own === null) return false;
    if (test === "before" || test === "less") return own < wanted;
    if (test === "after" || test === "greater") return own > wanted;
    return own === wanted;
  };
}

/** Tasks without a value come last both ways. Equal ones keep the order I dragged them into. */
function sort(tasks: Task[], { read, kind, options = [] }: ViewProperty, descending: boolean) {
  const position = new Map(options.map((option, index) => [option.value, index]));
  const value = (task: Task): string | number | null => {
    const own = read(task);
    if (!Array.isArray(own)) return own === "" ? null : own;
    const places = own.map((id) => position.get(id) ?? Infinity);
    return places.length > 0 ? Math.min(...places) : null;
  };
  const values = new Map(tasks.map((task) => [task.id, value(task)]));
  const text = kind === "text" ? new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }) : null;
  tasks.sort((a, b) => {
    const [x = null, y = null] = [values.get(a.id), values.get(b.id)];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    const order = text ? text.compare(String(x), String(y)) : x < y ? -1 : x > y ? 1 : 0;
    return descending ? -order : order;
  });
}

function group(tasks: Task[], property: ViewProperty | undefined): Group[] {
  if (!property?.groups) return [{ id: "all", name: "All tasks", by: null, tasks, edits: [] }];
  const { by, name, options = [], read, field } = property;
  const known = new Map(options.map((option) => [option.value, [] as Task[]]));
  const none: Task[] = [];
  for (const task of tasks) {
    const [value = ""] = read(task) as string[];
    (known.get(value) ?? none).push(task);
  }
  const groups = options.map(({ value, label }) => ({
    id: value,
    name: label,
    by,
    tasks: known.get(value) ?? [],
    edits: editsFor(by, value, field?.id),
  }));
  // Only a custom field can be empty.
  if (!field) return groups;
  return [...groups, { id: "none", name: `No ${name}`, by, tasks: none, edits: [{ set: "field", to: { id: field.id, value: null } }] }];
}

function editsFor(by: string, value: string, fieldId: string | undefined): TaskEdit[] {
  if (fieldId) return [{ set: "field", to: { id: fieldId, value: [value] } }];
  if (by === "priority") return [{ set: "priority", to: value } as TaskEdit];
  if (by === "list") return [{ set: "list", to: value }];
  // A list groups by its statuses, other places by category.
  const isCategory = value === "notStarted" || value === "active" || value === "done" || value === "cancelled";
  return [isCategory ? { set: "category", to: value } : { set: "status", to: value }];
}
