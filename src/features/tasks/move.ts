import type { Action } from "@/api";
import type { Group } from "@/features/views/arrange";

/**
 * Puts tasks into a group, right after another task or at the top. In a sorted
 * view the sort decides the place, so only the group changes.
 */
export function moveTo(ids: string[], group: Group, after: string | null, sorted: boolean): Action {
  return { kind: "editTasks", ids, edits: [...group.edits, ...(sorted ? [] : [{ set: "after", to: after } as const])] };
}

/** One step up, down or into the column on the side. Null when there is nowhere to go. */
export function moveStep(
  groups: Group[],
  ids: string[],
  to: "up" | "down" | "left" | "right",
  sorted: boolean,
): Action | null {
  const index = groups.findIndex((group) => group.tasks.some((task) => task.id === ids[0]));
  const from = groups[index];
  if (!from) return null;
  // Tasks from other groups stay where they are.
  const moving = from.tasks.filter((task) => ids.includes(task.id)).map((task) => task.id);
  const rest = from.tasks.filter((task) => !moving.includes(task.id));
  const row = from.tasks.findIndex((task) => task.id === moving[0]);

  if (to === "left" || to === "right") {
    const target = groups[index + (to === "left" ? -1 : 1)];
    return target ? moveTo(moving, target, target.tasks[Math.min(row, target.tasks.length) - 1]?.id ?? null, sorted) : null;
  }
  if (sorted) return null;
  const next = to === "up" ? row - 1 : row + 1;
  if (next < 0 || next > rest.length) return null;
  return moveTo(moving, { ...from, edits: [] }, rest[next - 1]?.id ?? null, false);
}
