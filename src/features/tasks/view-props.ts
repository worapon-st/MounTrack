import type { ViewConfig } from "@/api";
import type { Ghost } from "@/features/agent/waiting";
import type { Scope } from "@/features/data/workspace";
import type { Group } from "@/features/views/arrange";
import type { TaskView } from "./use-task-view";

/** What a board and a list both get. */
export interface TasksProps {
  scope: Scope;
  groups: Group[];
  /** Tasks that the agent would add, by the id of the group they would be in. */
  ghosts: ReadonlyMap<string, Ghost[]>;
  config: ViewConfig;
  view: TaskView;
  /** The sort decides the order, so a task cannot be dragged to a place in it. */
  sorted: boolean;
}
