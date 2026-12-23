import type { Task } from "@/api";

/** Where a dragged card would go. */
export interface DropTarget {
  /** The column. */
  group: string;
  /** The card above it, or null for the top. */
  after: string | null;
  /** Where the line is drawn, from the top of the cards. */
  y: number;
}

type Point = { x: number; y: number };

const columns = "[data-column]";
/** Half of the space between two cards. */
const halfGap = 4;

/** The column under a point. A column goes on below its last card, because people aim there. */
export function columnAt(board: Element, { x, y }: Point): HTMLElement | undefined {
  const outer = board.getBoundingClientRect();
  if (x < outer.left || x > outer.right || y < outer.top || y > outer.bottom) return undefined;
  const all = [...board.querySelectorAll<HTMLElement>(columns)];
  const away = (column: HTMLElement) => {
    const { left, right } = column.getBoundingClientRect();
    return Math.max(left - x, x - right, 0);
  };
  return all.reduce<HTMLElement | undefined>((best, next) => (best && away(best) <= away(next) ? best : next), undefined);
}

/** Reads the cards on screen, so it holds for any height and any scroll position. */
export function targetAt(board: Element, point: Point, tasksOf: (group: string) => Task[], moving: ReadonlySet<string>): DropTarget | null {
  const column = columnAt(board, point);
  const group = column?.dataset.column;
  if (!column || group === undefined) return null;
  const tasks = tasksOf(group);
  const cards = [...column.querySelectorAll<HTMLElement>("[data-task]")]
    .map((card) => ({ index: tasks.findIndex((task) => task.id === card.dataset.task), box: card.getBoundingClientRect() }))
    .filter((card) => card.index >= 0)
    .sort((a, b) => a.index - b.index);
  const top = column.querySelector("[data-cards]")?.getBoundingClientRect().top ?? 0;

  const above = cards.findLast(({ box }) => box.top + box.height / 2 < point.y);
  const [first] = cards;
  const line = above ? above.box.bottom + halfGap : first ? first.box.top - halfGap : top + halfGap;
  // The cards being dragged leave, so the one above is the next that stays.
  let index = above ? above.index : (first?.index ?? 0) - 1;
  while (index >= 0 && moving.has(tasks[index]?.id ?? "")) index -= 1;
  return { group, after: tasks[index]?.id ?? null, y: line - top };
}

/** Whether the cards would end up exactly where they are. */
export function staysPut(tasks: Task[], ids: string[], after: string | null, sorted: boolean): boolean {
  const own = new Set(tasks.map((task) => task.id));
  if (!ids.every((id) => own.has(id))) return false;
  if (sorted) return true;
  const moving = new Set(ids);
  const rest = tasks.filter((task) => !moving.has(task.id)).map((task) => task.id);
  const at = after === null ? 0 : rest.indexOf(after) + 1;
  const next = [...rest.slice(0, at), ...ids, ...rest.slice(at)];
  return tasks.every((task, index) => task.id === next[index]);
}
