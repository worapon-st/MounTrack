import type { Field, FilterTest, Task } from "@/api";
import { listsIn, progressOf, type Scope, type Workspace } from "@/features/data/workspace";
import { categories, categoryNames, priorities, priorityNames } from "@/features/tasks/names";
import { dayOf } from "@/lib/calendar";

/** `choice` is one or more out of a set. The others hold a single value. */
export type PropertyKind = "choice" | "date" | "number" | "text";

/** Something a view can filter, sort, group by or show. */
export interface ViewProperty {
  /** The name saved in a view, such as `due` or `field:` and an id. */
  by: string;
  name: string;
  kind: PropertyKind;
  /** The value of a choice is the ids of what is chosen, in no order. */
  read: (task: Task) => string[] | string | number | null;
  options?: { value: string; label: string }[];
  field?: Field;
  /** Whether a board can have a column for each option. */
  groups?: boolean;
}

export const testNames: Record<PropertyKind, Partial<Record<FilterTest, string>>> = {
  choice: { is: "is", isNot: "is not", empty: "is empty", notEmpty: "is not empty" },
  date: { is: "is on", before: "is before", after: "is after", empty: "is empty", notEmpty: "is not empty" },
  number: { is: "is", less: "is less than", greater: "is more than", empty: "is empty", notEmpty: "is not empty" },
  text: { contains: "contains", empty: "is empty", notEmpty: "is not empty" },
};

/** The fields that every list in this place has. */
export function fieldsOf({ structure, list, folder }: Workspace, scope: Scope): Field[] {
  const spaceId = (scope.kind === "list" ? list : folder).get(scope.id)?.spaceId ?? scope.id;
  return structure.fields.filter(
    (field) => field.spaceId === spaceId && (field.listId === null || (scope.kind === "list" && field.listId === scope.id)),
  );
}

/** A list has its own statuses. A place that mixes lists goes by what the statuses mean. */
function statusProperty(workspace: Workspace, scope: Scope): ViewProperty {
  const base = { by: "status", name: "Status", kind: "choice", groups: true } as const;
  if (scope.kind === "list") {
    const options = workspace.statusesOf(scope.id).map(({ id, name }) => ({ value: id, label: name }));
    return { ...base, options, read: (task) => [task.statusId] };
  }
  const used = new Set(listsIn(workspace, scope).flatMap((list) => workspace.statusesOf(list.id).map((status) => status.category)));
  return {
    ...base,
    options: categories.filter((category) => used.has(category)).map((value) => ({ value, label: categoryNames[value] })),
    read: (task) => [workspace.status.get(task.statusId)?.category ?? ""],
  };
}

function fieldProperty(field: Field): ViewProperty {
  const base = { by: `field:${field.id}`, name: field.name, field };
  const value = (task: Task) => task.fields[field.id];
  switch (field.type) {
    case "select":
    case "multiSelect":
      return {
        ...base,
        kind: "choice",
        groups: field.type === "select",
        options: field.options.map(({ id, name }) => ({ value: id, label: name })),
        read: (task) => (value(task) as string[] | undefined) ?? [],
      };
    case "checkbox":
      return {
        ...base,
        kind: "choice",
        options: [
          { value: "yes", label: "Checked" },
          { value: "no", label: "Not checked" },
        ],
        read: (task) => [value(task) === true ? "yes" : "no"],
      };
    default:
      return {
        ...base,
        kind: field.type === "number" ? "number" : field.type === "date" ? "date" : "text",
        read: (task) => (value(task) as string | number | undefined) ?? null,
      };
  }
}

/** Everything a view of this place can use, in the order the menus show it. */
export function propertiesOf(workspace: Workspace, scope: Scope): ViewProperty[] {
  return [
    statusProperty(workspace, scope),
    {
      by: "priority",
      name: "Priority",
      kind: "choice",
      groups: true,
      options: priorities.map((value) => ({ value, label: priorityNames[value] })),
      read: (task) => [task.priority],
    },
    { by: "due", name: "Due date", kind: "date", read: (task) => task.dueDate },
    { by: "start", name: "Start date", kind: "date", read: (task) => task.startDate },
    { by: "steps", name: "Steps", kind: "number", read: (task) => progressOf(workspace, task).total || null },
    { by: "estimate", name: "Estimate", kind: "number", read: (task) => task.estimateMinutes },
    { by: "tracked", name: "Time tracked", kind: "number", read: (task) => Math.round(task.trackedSeconds / 60) || null },
    {
      by: "tags",
      name: "Tags",
      kind: "choice",
      options: workspace.structure.tags.map(({ id, name }) => ({ value: id, label: name })),
      read: (task) => task.tags,
    },
    ...(scope.kind === "list"
      ? []
      : [
          {
            by: "list",
            name: "List",
            kind: "choice",
            groups: true,
            options: listsIn(workspace, scope).map(({ id, name }) => ({ value: id, label: name })),
            read: (task: Task) => [task.listId],
          } as const,
        ]),
    { by: "title", name: "Title", kind: "text", read: (task) => task.title },
    { by: "created", name: "Created", kind: "date", read: (task) => dayOf(task.createdAt) },
    { by: "updated", name: "Changed", kind: "date", read: (task) => dayOf(task.updatedAt) },
    ...fieldsOf(workspace, scope).map(fieldProperty),
  ];
}
