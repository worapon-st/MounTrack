import { closestCenter, DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import type { MenuItem } from "@/components/ui/menu";
import { cn } from "@/lib/cn";

type Item = { id: string };
type RowsProps<T extends Item> = {
  label: string;
  items: T[];
  /** Puts one right after another, or first. */
  onPlace: (id: string, after: string | null) => void;
  /** The row, and the menu items that move it. */
  children: (item: T, moves: MenuItem[]) => ReactNode;
};

/** Rows that can be put in order by dragging, with Ctrl and the arrows, or from their menu. The arrows walk through them. */
export function Rows<T extends Item>({ label, items, onPlace, children }: RowsProps<T>) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const focused = useRef<Element | null>(null);
  const order = items.map((item) => item.id).join();
  // The browser drops the focus of a row that moves in the page.
  useEffect(() => {
    if (focused.current instanceof HTMLElement && focused.current.isConnected) focused.current.focus();
    focused.current = null;
  }, [order]);

  const step = (id: string, by: 1 | -1) => {
    const index = items.findIndex((item) => item.id === id);
    if (index + by < 0 || index + by >= items.length) return undefined;
    return () => onPlace(id, items[by > 0 ? index + 1 : index - 2]?.id ?? null);
  };
  const moves = (id: string): MenuItem[] =>
    ([["Move up", ArrowUp, "↑", -1], ["Move down", ArrowDown, "↓", 1]] as const).map(([name, icon, key, by]) => {
      const move = step(id, by);
      return { label: name, icon, keys: ["Ctrl", key], disabled: !move, onSelect: () => move?.() };
    });

  function onKeyDown(event: KeyboardEvent) {
    const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : null;
    const { target } = event;
    if (!by || event.defaultPrevented || event.shiftKey || event.altKey || !(target instanceof HTMLElement)) return;
    const row = target.closest("li");
    if (!row?.dataset["row"]) return;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const move = step(row.dataset["row"], by);
      if (!move) return;
      focused.current = target;
      move();
      return;
    }
    // In text of several lines the arrows move the cursor first.
    if (target instanceof HTMLTextAreaElement && target.clientHeight > 36) return;
    event.preventDefault();
    const beside = by > 0 ? row.nextElementSibling : row.previousElementSibling;
    // Counted from the end, because a row can do without the box in front.
    if (beside) controls(beside).at(controls(row).indexOf(target) - controls(row).length)?.focus();
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        const to = items.findIndex((item) => item.id === over?.id);
        const from = items.findIndex((item) => item.id === active.id);
        if (to < 0 || to === from) return;
        onPlace(String(active.id), items[to > from ? to : to - 1]?.id ?? null);
      }}
    >
      <ul aria-label={label} onKeyDown={onKeyDown}>
        {items.map((item, index) => (
          <Row key={item.id} id={item.id} index={index}>
            {children(item, moves(item.id))}
          </Row>
        ))}
      </ul>
    </DndContext>
  );
}

const controls = (row: Element) => [...row.querySelectorAll<HTMLElement>("button, textarea")];

function Row({ id, index, children }: { id: string; index: number; children: ReactNode }) {
  const { setNodeRef, setActivatorNodeRef, listeners, transform, isDragging, active } = useDraggable({ id, data: { index } });
  const drop = useDroppable({ id });
  const from = active?.data.current?.["index"] as number | undefined;
  const target = drop.isOver && from !== undefined && from !== index;
  return (
    <li
      ref={(row) => {
        setNodeRef(row);
        drop.setNodeRef(row);
      }}
      data-row={id}
      style={transform ? { transform: `translateY(${transform.y}px)` } : undefined}
      className={cn(
        "group/item relative flex min-h-11 items-center gap-2.75 rounded-md px-2.25 py-1 transition-colors duration-150 hover:bg-muted",
        isDragging && "z-10 border bg-background shadow-float",
      )}
    >
      {target && (
        <span aria-hidden className={cn("absolute inset-x-0 h-0.5 rounded-full bg-foreground", from < index ? "-bottom-px" : "-top-px")} />
      )}
      {/* For the mouse only. The keys and the menu do the same. */}
      <span
        ref={setActivatorNodeRef}
        {...listeners}
        aria-hidden
        data-testid="grip"
        className="absolute inset-y-0 -left-4.5 grid w-4.5 cursor-grab touch-none place-items-center text-muted-foreground opacity-0 transition-opacity duration-150 group-hover/item:opacity-100"
      >
        <GripVertical className="size-4 stroke-[1.75]" />
      </span>
      {children}
    </li>
  );
}
