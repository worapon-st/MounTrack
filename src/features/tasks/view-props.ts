import type { ViewConfig } from "@/api";
import type { Scope } from "@/features/data/workspace";
import type { Group } from "@/features/views/arrange";
import type { TaskView } from "./use-task-view";

/** What a board and a list both get. */
export interface TasksProps {
  scope: Scope;
  groups: Group[];
  config: ViewConfig;
  view: TaskView;
  /** The sort decides the order, so a task cannot be dragged to a place in it. */
  sorted: boolean;
}
