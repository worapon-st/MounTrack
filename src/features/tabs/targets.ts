import {
  Box,
  FileText,
  House,
  Layers,
  MessageSquare,
  Settings,
  Shapes,
  Trash2,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import type { Space, TabTarget } from "@/api";

type PageKind = Exclude<TabTarget["kind"], "space">;

/** Name and icon of every page. The sidebar, tabs and palette all read this. */
export const pages: Record<PageKind, { label: string; icon: LucideIcon }> = {
  today: { label: "Today", icon: House },
  projects: { label: "Projects", icon: Box },
  docs: { label: "Docs", icon: FileText },
  graph: { label: "Graph", icon: Waypoints },
  chat: { label: "Chat", icon: MessageSquare },
  trash: { label: "Trash", icon: Trash2 },
  settings: { label: "Settings", icon: Settings },
  components: { label: "Components", icon: Shapes },
};

export function describeTarget(target: TabTarget, spaces: Space[]): { label: string; icon: LucideIcon } {
  if (target.kind !== "space") return pages[target.kind];
  return { label: spaces.find((space) => space.id === target.id)?.name ?? "Missing space", icon: Layers };
}
