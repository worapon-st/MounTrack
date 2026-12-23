import type { Workspace } from "@/features/data/workspace";
import { isClosed } from "@/features/data/workspace";
import { cn } from "@/lib/cn";
import { lineBetween, type Box } from "./days";
import type { Drag } from "./use-bar-drag";

type LinesProps = {
  /** The tasks on this timeline, by id, with the place of their row. */
  rows: ReadonlyMap<string, number>;
  /** Where a bar is, or nothing without dates. */
  boxOf: (id: string) => Box | null;
  workspace: Workspace;
  /** The rows in sight, from top to bottom. */
  top: number;
  bottom: number;
  current: string | null;
  drag: Drag | null;
};

/** From each task to the ones that wait for it. A line is red when the next one starts too early. */
export function Lines({ rows, boxOf, workspace, top, bottom, current, drag }: LinesProps) {
  const found: { key: string; path: string; early: boolean; near: boolean }[] = [];
  for (const id of rows.keys()) {
    const task = workspace.task.get(id);
    for (const blocker of task?.blockedBy ?? []) {
      if (!rows.has(blocker)) continue;
      const [from, to] = [boxOf(blocker), boxOf(id)];
      // In a long plan, lines between two tasks that are both out of sight would cover it.
      if (!from || !to || ![from, to].some(({ y }) => y >= top && y <= bottom)) continue;
      const before = workspace.task.get(blocker);
      found.push({
        key: `${blocker} ${id}`,
        path: lineBetween(from, to),
        early: to.left < from.right && before !== undefined && !isClosed(workspace, before),
        near: current === id || current === blocker,
      });
    }
  }
  const start = drag?.kind === "link" ? boxOf(drag.id) : null;
  return (
    // It is one pixel large and draws outside of itself, because a picture as large as the page costs too much.
    <svg aria-hidden data-lines className="pointer-events-none absolute top-0 left-0 size-px overflow-visible">
      {found
        .sort((a, b) => Number(a.near) - Number(b.near))
        .map(({ key, path, early, near }) => (
          <path
            key={key}
            d={path}
            data-early={early || undefined}
            className={cn("fill-none stroke-muted-foreground/70 stroke-[1.5]", near && "stroke-foreground", early && "stroke-destructive")}
          />
        ))}
      {start && drag?.kind === "link" && (
        <path d={`M${start.right + 12} ${start.y}L${drag.x} ${drag.y}`} className="fill-none stroke-foreground stroke-[1.5]" />
      )}
    </svg>
  );
}
