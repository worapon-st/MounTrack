import { useMemo, useState } from "react";
import type { Action, Task } from "@/api";
import type { Ghost, Move } from "@/features/agent/waiting";
import { isClosed } from "@/features/data/workspace";
import { useWorkspace } from "@/features/shell/shell-context";
import type { Group } from "@/features/views/arrange";
import { inOrder, resize, type Zoom } from "./days";

export interface Place {
  zoom: Zoom;
  /** The day at the left edge, as a number with a fraction. Null puts today in sight. */
  left: number | null;
}

/** Coming back to a tab finds it as I left it, until the app closes. */
const remembered = new Map<string, Place>();

export type Line = { kind: "group"; group: Group } | { kind: "task"; task: Task } | { kind: "ghost"; move: Move };

export interface Timeline {
  lines: Line[];
  /** Other days for tasks that are there, by the id of the task. */
  moves: ReadonlyMap<string, Move>;
  /** The ids on screen. A timeline is one column. */
  columns: string[][];
  zoom: Zoom;
  setZoom: (zoom: Zoom) => void;
  /** Where it was scrolled to, kept outside of what is drawn. */
  place: () => Place;
  keep: (left: number) => void;
  /** The keys: tasks a day earlier or later, or one a day longer or shorter. */
  step: (ids: string[], to: "up" | "down" | "left" | "right") => Action | null;
  stretch: (task: Task | undefined, by: 1 | -1) => Action | null;
}

/** The rows of a timeline, the earliest first. */
export function useTimeline(key: string, groups: Group[], ghosts: ReadonlyMap<string, Ghost[]>, suggested: readonly Move[], folded: ReadonlySet<string>, sorted: boolean): Timeline {
  const workspace = useWorkspace();
  const [zoom, setZoom] = useState<Zoom>(() => remembered.get(key)?.zoom ?? "day");
  const { lines, columns } = useMemo(() => {
    const lines = groups.flatMap((group): Line[] => {
      const ordered = { ...group, tasks: inOrder(group.tasks, sorted, (task) => isClosed(workspace, task)) };
      const fresh = (ghosts.get(group.id) ?? []).map(({ task, suggestion }): Line => ({ kind: "ghost", move: { task, suggestions: [suggestion], isNew: true } }));
      if (group.by && ordered.tasks.length === 0 && fresh.length === 0) return [];
      return [
        ...(group.by ? [{ kind: "group", group: ordered } as const] : []),
        ...(folded.has(group.id) ? [] : [...ordered.tasks.map((task) => ({ kind: "task", task }) as const), ...fresh]),
      ];
    });
    return { lines, columns: [lines.flatMap((line) => (line.kind === "task" ? [line.task.id] : []))] };
  }, [workspace, groups, ghosts, folded, sorted]);
  const moves = useMemo(() => new Map(suggested.filter(({ isNew }) => !isNew).map((move) => [move.task.id, move])), [suggested]);

  const place = () => remembered.get(key) ?? { zoom, left: null };
  return {
    lines,
    moves,
    columns,
    zoom,
    setZoom: (next) => {
      remembered.set(key, { ...place(), zoom: next });
      setZoom(next);
    },
    place,
    keep: (left) => remembered.set(key, { zoom, left }),
    step: (ids, to) => {
      const dated = ids.filter((id) => workspace.task.get(id)?.startDate || workspace.task.get(id)?.dueDate);
      if (dated.length === 0 || to === "up" || to === "down") return null;
      return { kind: "editTasks", ids: dated, edits: [{ set: "shift", to: to === "right" ? 1 : -1 }] };
    },
    stretch: (task, by) => (task ? resize(task, "to", by) : null),
  };
}
