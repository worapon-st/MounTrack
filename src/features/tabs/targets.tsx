import {
  Box,
  CircleHelp,
  FileText,
  Folder,
  Hash,
  House,
  Layers,
  List,
  MessageSquare,
  Settings,
  Shapes,
  Timer,
  Trash2,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import { createElement } from "react";
import type { Project, TabTarget } from "@/api";
import type { Workspace } from "@/features/data/workspace";
import { StatusMark } from "@/features/tasks/status-mark";
import { cn } from "@/lib/cn";

/** The items that open in a tab and can be a favourite. */
export type ItemTarget = Extract<TabTarget, { id: string }>;
export type PageKind = Exclude<TabTarget["kind"], ItemTarget["kind"]>;

export const isItem = (target: TabTarget): target is ItemTarget => "id" in target;

/** Name and icon of every page. The sidebar, tabs and palette all read this. */
export const pages: Record<PageKind, { label: string; icon: LucideIcon }> = {
  today: { label: "Today", icon: House },
  projects: { label: "Projects", icon: Box },
  docs: { label: "Docs", icon: FileText },
  graph: { label: "Graph", icon: Waypoints },
  chat: { label: "Chat", icon: MessageSquare },
  time: { label: "Time", icon: Timer },
  trash: { label: "Trash", icon: Trash2 },
  settings: { label: "Settings", icon: Settings },
  components: { label: "Components", icon: Shapes },
};

/** A list with an outcome is a project. The box tells it from a plain list of things. */
export const listIcon = ({ summary, status, startDate, dueDate }: Project): LucideIcon =>
  summary !== "" || status !== null || startDate !== null || dueDate !== null ? Box : List;

export const itemNames = { space: "space", folder: "folder", list: "list", task: "task", doc: "doc", tag: "tag" };

export function labelOf(target: TabTarget, workspace: Workspace): string {
  if (!isItem(target)) return pages[target.kind].label;
  const item = workspace[target.kind].get(target.id);
  const name = item && ("title" in item ? item.title : item.name);
  return name ?? `Missing ${itemNames[target.kind]}`;
}

export function existsIn(workspace: Workspace, target: TabTarget): boolean {
  return !isItem(target) || workspace[target.kind].has(target.id);
}

type TargetIconProps = { target: TabTarget; workspace: Workspace; className?: string };

/** The icon of a page, a place or a task. A task shows its status. */
export function TargetIcon({ target, workspace, className = "size-4" }: TargetIconProps) {
  if (target.kind === "task") {
    const status = workspace.status.get(workspace.task.get(target.id)?.statusId ?? "");
    if (status) return <StatusMark status={status} step={workspace.step.get(status.id)} className={className} />;
  }
  return createElement(placeIcon(target, workspace), {
    "aria-hidden": true,
    className: cn("shrink-0 stroke-[1.75]", className),
  });
}

function placeIcon(target: TabTarget, workspace: Workspace): LucideIcon {
  if (!isItem(target)) return pages[target.kind].icon;
  if (target.kind === "space") return Layers;
  if (target.kind === "folder") return Folder;
  if (target.kind === "tag") return Hash;
  if (target.kind === "doc") return workspace.docsIn.has(target.id) ? Folder : FileText;
  const list = target.kind === "list" ? workspace.list.get(target.id) : undefined;
  return list ? listIcon(list.project) : CircleHelp;
}
