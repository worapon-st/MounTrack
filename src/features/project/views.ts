import { Box, List, SquareKanban, type LucideIcon } from "lucide-react";

export type ProjectView = "overview" | "board" | "list";

/** The ways to look at a space, a folder or a list. */
export const projectViews: readonly { value: ProjectView; label: string; icon: LucideIcon }[] = [
  { value: "overview", label: "Overview", icon: Box },
  { value: "board", label: "Board", icon: SquareKanban },
  { value: "list", label: "List", icon: List },
];
