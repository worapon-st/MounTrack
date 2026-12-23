import { AlignLeft, CalendarDays, Clock, FilePlus2, FileText, FolderInput, Gauge, Hash, Link, ListChecks, ListPlus, Pencil, SignalHigh, CircleDot, Waypoints, type LucideIcon } from "lucide-react";
import type { ItemRef, Suggestion, Task, TaskEdit } from "@/api";
import type { Workspace } from "@/features/data/workspace";
import { priorityNames } from "@/features/tasks/names";
import { formatDue } from "@/lib/calendar";
import { formatDuration } from "@/lib/duration";
import { cutLinks } from "@/lib/links";

/** One value that a suggestion changes. */
export interface Change {
  icon: LucideIcon;
  name: string;
  /** What it is now, or null when there is nothing. */
  from: string | null;
  to: string;
}

const named = (items: ReadonlyMap<string, { name: string }>, id: string | null | undefined) => (id ? (items.get(id)?.name ?? null) : null);

/** What an edit of a task means, in a few words. */
export function changeOf(edit: TaskEdit, task: Task | undefined, workspace: Workspace, today: string): Change | null {
  const day = (key: string | null | undefined) => (key ? formatDue(key, today) : null);
  switch (edit.set) {
    case "title":
      return { icon: Pencil, name: "Title", from: task?.title ?? null, to: edit.to };
    case "description":
      return { icon: AlignLeft, name: "Description", from: null, to: edit.to.trim() ? "New description" : "No description" };
    case "status":
      return { icon: CircleDot, name: "Status", from: named(workspace.status, task?.statusId), to: named(workspace.status, edit.to) ?? "A deleted status" };
    case "priority":
      return { icon: SignalHigh, name: "Priority", from: task && task.priority !== "none" ? priorityNames[task.priority] : null, to: priorityNames[edit.to] };
    case "start":
      return { icon: CalendarDays, name: "Start date", from: day(task?.startDate), to: edit.to ? `From ${day(edit.to)}` : "No start date" };
    case "due":
      return { icon: CalendarDays, name: "Due date", from: day(task?.dueDate), to: day(edit.to) ?? "No due date" };
    case "dueTime":
      return { icon: Clock, name: "Due time", from: task?.dueTime ?? null, to: edit.to ?? "No time" };
    case "estimate":
      return { icon: Gauge, name: "Estimate", from: task?.estimateMinutes ? formatDuration(task.estimateMinutes) : null, to: edit.to ? formatDuration(edit.to) : "No estimate" };
    case "addTag":
      return { icon: Hash, name: "Tag", from: null, to: edit.to };
    case "removeTag":
      return { icon: Hash, name: "Tag", from: null, to: `Without ${named(workspace.tag, edit.to) ?? "a tag"}` };
    case "list":
      return { icon: FolderInput, name: "List", from: named(workspace.list, task?.listId), to: named(workspace.list, edit.to) ?? "A deleted list" };
    case "addBlocker":
      return { icon: Waypoints, name: "Blocked by", from: null, to: `After “${workspace.task.get(edit.to)?.title ?? "a deleted task"}”` };
    default:
      return null;
  }
}

export function changesOf(suggestion: Suggestion, workspace: Workspace, today: string): Change[] {
  const { action } = suggestion;
  if (action.kind === "editTasks") return action.edits.flatMap((edit) => changeOf(edit, workspace.task.get(action.ids[0] ?? ""), workspace, today) ?? []);
  if (action.kind === "createTask" || action.kind === "messageToTask") return action.edits.flatMap((edit) => changeOf(edit, undefined, workspace, today) ?? []);
  return [];
}

/** The Markdown it would write, if any. */
export function writingOf({ action }: Suggestion): string {
  if (action.kind === "appendToDoc") return action.text;
  if (action.kind === "createDoc") return action.body;
  if (action.kind === "editTasks" || action.kind === "createTask" || action.kind === "messageToTask") {
    return action.edits.find((edit) => edit.set === "description")?.to ?? "";
  }
  return "";
}

/** The links between items that a suggestion would make. */
export function linksOf(suggestion: Suggestion): { from: ItemRef; to: ItemRef }[] {
  const { action } = suggestion;
  const from: ItemRef | null = action.kind === "appendToDoc" ? { kind: "doc", id: action.id } : action.kind === "editTasks" ? { kind: "task", id: action.ids[0] ?? "" } : null;
  if (!from) return [];
  const to = new Map(cutLinks(writingOf(suggestion)).flatMap((piece) => ("target" in piece && piece.target.id !== from.id ? [[piece.target.id, piece.target] as const] : [])));
  return [...to.values()].map(({ kind, id }) => ({ from, to: { kind, id } }));
}

/** Suggestions that are one thing to decide, such as three subtasks of one task. */
export interface SuggestionGroup {
  key: string;
  icon: LucideIcon;
  title: string;
  /** What it is, without its name, for where the name is already there. */
  short: string;
  reason: string;
  suggestions: Suggestion[];
}

const many = (count: number, one: string, more = `${one}s`) => (count === 1 ? one : `${count} ${more}`);

/** The same kind of change, for the same thing, from the same request. */
export function groupSuggestions(suggestions: readonly Suggestion[], workspace: Workspace, today: string): SuggestionGroup[] {
  const groups = Map.groupBy(suggestions, (suggestion) => {
    const { action, run, id } = suggestion;
    if (action.kind === "editTasks") {
      const [edit] = action.edits;
      return `${run} ${action.edits.length === 1 && edit?.set === "due" ? `due ${edit.to}` : id}`;
    }
    if (action.kind === "createTask") return `${run} new ${action.parentId ?? action.listId}`;
    return `${run} ${id}`;
  });
  return [...groups].map(([key, own]) => ({ key, ...headOf(own, workspace, today), reason: [...new Set(own.map(({ reason }) => reason))].slice(0, 2).join(" "), suggestions: own }));
}

function headOf(own: Suggestion[], workspace: Workspace, today: string): Pick<SuggestionGroup, "icon" | "title" | "short"> {
  const [first] = own;
  const count = own.length;
  if (!first) return { icon: Pencil, title: "", short: "" };
  const { action, title } = first;
  const listName = (id: string) => workspace.list.get(id)?.name ?? "a deleted list";
  switch (action.kind) {
    case "editTasks": {
      const [edit] = action.edits;
      if (action.edits.length === 1 && edit?.set === "due" && edit.to) {
        const day = formatDue(edit.to, today).replace(/^To/, "to");
        return { icon: CalendarDays, title: count === 1 ? `Move “${title}” to ${day}` : `Move ${count} tasks to ${day}`, short: many(count, "New due date", "new due dates") };
      }
      return { icon: Pencil, title: `Change “${title}”`, short: "Changes to the task" };
    }
    case "createTask": {
      const parent = action.parentId && workspace.task.get(action.parentId)?.title;
      if (parent) return { icon: ListChecks, title: `Add ${many(count, "a subtask", "subtasks")} to “${parent}”`, short: many(count, "1 new subtask", "new subtasks") };
      return { icon: ListPlus, title: count === 1 ? `Add “${title}” to ${listName(action.listId)}` : `Add ${count} tasks to ${listName(action.listId)}`, short: many(count, "New task", "new tasks") };
    }
    case "messageToTask":
      return { icon: ListPlus, title: `Make a note a task in ${listName(action.listId)}`, short: `New task in ${listName(action.listId)}` };
    case "createDoc":
      return { icon: FilePlus2, title: `New doc “${title}”`, short: "New doc" };
    case "messageToDoc":
      return { icon: FileText, title: `Add a note to “${title}”`, short: `Add to ${title}` };
    case "appendToDoc": {
      const links = linksOf(first);
      const [link] = links;
      if (link && links.length === 1 && action.text.length < 200) return { icon: Link, title: `Link “${title}” to “${nameOf(link.to, workspace)}”`, short: "New link" };
      return { icon: FileText, title: `Add to “${title}”`, short: "New text at the end" };
    }
    default:
      return { icon: Pencil, title, short: title };
  }
}

export function nameOf({ kind, id }: ItemRef, workspace: Workspace): string {
  if (kind === "task") return workspace.task.get(id)?.title ?? "a deleted task";
  if (kind === "doc") return workspace.doc.get(id)?.title ?? "a deleted doc";
  if (kind === "list" || kind === "folder" || kind === "space") return workspace[kind].get(id)?.name ?? `a deleted ${kind}`;
  return "a note";
}
