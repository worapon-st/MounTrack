import { Box, CalendarDays, ChartGantt, List, SquareKanban, type LucideIcon } from "lucide-react";
import type { Layout } from "@/api";

export type ProjectView = "overview" | Layout;

/** The ways to look at a space, a folder or a list. */
export const projectViews: readonly { value: ProjectView; label: string; icon: LucideIcon }[] = [
  { value: "overview", label: "Overview", icon: Box },
  { value: "board", label: "Board", icon: SquareKanban },
  { value: "list", label: "List", icon: List },
  { value: "calendar", label: "Calendar", icon: CalendarDays },
  { value: "timeline", label: "Timeline", icon: ChartGantt },
];
