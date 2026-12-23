import type { Priority, StatusCategory } from "@/api";
import type { StatusShape } from "@/components/ui/status-icon";

export const priorities: readonly Priority[] = ["urgent", "high", "normal", "low", "none"];
export const priorityNames: Record<Priority, string> = {
  urgent: "Urgent",
  high: "High",
  normal: "Normal",
  low: "Low",
  none: "No priority",
};

export const categories: readonly StatusCategory[] = ["notStarted", "active", "done", "cancelled"];
export const categoryNames: Record<StatusCategory, string> = {
  notStarted: "Not started",
  active: "Active",
  done: "Done",
  cancelled: "Cancelled",
};
export const categoryShapes: Record<StatusCategory, StatusShape> = {
  notStarted: "todo",
  active: "progress",
  done: "done",
  cancelled: "cancelled",
};
