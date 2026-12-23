import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors, type Announcements, type CollisionDetection } from "@dnd-kit/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ContextMenu } from "@/components/ui/menu";
import { listsIn, tasksIn } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { moveTo } from "@/features/tasks/move";
import { taskMenu } from "@/features/tasks/task-menu";
import type { TasksProps } from "@/features/tasks/view-props";
import type { Group } from "@/features/views/arrange";
import { propertiesOf } from "@/features/views/properties";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import { LiftedCard } from "./card";
import { Column } from "./column";
import { columnAt } from "./drop-target";
import { AllFiltered, NoLists } from "./empty-board";
import { useCardDrag } from "./use-card-drag";

const nothing: ReadonlySet<string> = new Set();

/** Tasks as cards, one column for each group. */
export function Board({ scope, groups, config, view, sorted }: TasksProps) {
  const shell = useShell();
  const { workspace, run } = shell;
  const today = useToday();
  const pointing = useRef(false);
  /** The card that was just dropped, until it shows in its new place. */
  const dropped = useRef<{ id: string; groups: Group[] } | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const { board, drag, target, start, drop, stop } = useCardDrag({
    groups,
    sorted,
    together: view.together,
    onDrop: (ids, group, after) => {
      dropped.current = { id: ids[0] ?? "", groups };
      run(moveTo(ids, group, after, sorted));
    },
  });
  // In another column it is another element, so the focus has to follow it there.
  useEffect(() => {
    if (!dropped.current || dropped.current.groups === groups) return;
    const card = board.current?.querySelector<HTMLElement>(`[data-task="${CSS.escape(dropped.current.id)}"]`);
    dropped.current = null;
    card?.focus({ preventScroll: true });
  }, [groups, board]);
  const lifted = useMemo(() => (drag ? new Set(drag.ids) : nothing), [drag]);
  const held = drag && workspace.task.get(drag.id);

  const total = groups.reduce((sum, group) => sum + group.tasks.length, 0);
  const lists = listsIn(workspace, scope);
  const [firstList] = lists;
  if (!firstList) return <NoLists scope={scope} />;
  if (total === 0 && config.filters.length > 0 && tasksIn(workspace, scope).length > 0) return <AllFiltered scope={scope} />;

  const sortedBy = config.sort
    ? (propertiesOf(workspace, scope).find((property) => property.by === config.sort?.by)?.name.toLowerCase() ?? null)
    : null;
  const release = () => {
    pointing.current = false;
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={underPointer}
      accessibility={{ announcements: announce(shell.workspace.task), screenReaderInstructions: { draggable: "Hold Ctrl and press an arrow key to move a task." } }}
      onDragStart={({ active, activatorEvent }) => start(String(active.id), activatorEvent)}
      onDragEnd={drop}
      onDragCancel={stop}
    >
      <div
        className="min-h-0 flex-1"
        onPointerDownCapture={() => {
          pointing.current = true;
          dropped.current = null;
        }}
        onPointerUpCapture={release}
        onPointerCancelCapture={release}
        onContextMenuCapture={(event) => {
          const card = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-task]") : null;
          if (card?.dataset.task) setMenuFor(card.dataset.task);
          else event.stopPropagation();
        }}
      >
        <ContextMenu
          items={
            menuFor === null
              ? []
              : taskMenu(shell, {
                  ids: view.together(menuFor),
                  openPanel: () => view.openPanel(menuFor),
                  openTab: () => view.openTab(menuFor),
                })
          }
        >
          {/* The bar for the selection floats at the bottom, so the columns end above it. */}
          <div
            ref={board}
            data-board
            className={cn("scroll-quiet flex h-full items-start overflow-x-auto px-6", view.selected.size > 0 ? "pb-21" : "pb-6")}
          >
            <div className="flex max-h-full min-h-80 min-w-full gap-3">
              {groups.map((group, index) => (
                <Column
                  key={group.id}
                  group={group}
                  listId={group.by === "list" ? group.id : firstList.id}
                  workspace={workspace}
                  view={view}
                  show={config.show}
                  today={today}
                  lifted={lifted}
                  target={target?.group === group.id ? target : null}
                  sortedBy={sorted ? (sortedBy ?? "something else") : null}
                  emptyText={total === 0 && index === 0 ? "Nothing here yet. Press C, or add a task below." : "No tasks"}
                  pointing={pointing}
                />
              ))}
            </div>
          </div>
        </ContextMenu>
      </div>
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {held && <LiftedCard task={held} workspace={workspace} show={config.show} today={today} count={drag.ids.length} />}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

/** The column under the pointer is the one that scrolls by itself. */
const underPointer: CollisionDetection = ({ pointerCoordinates, droppableContainers }) => {
  const board = document.querySelector("[data-board]");
  if (!pointerCoordinates || !board) return [];
  const id = columnAt(board, pointerCoordinates)?.dataset.column;
  const container = droppableContainers.find((droppable) => droppable.id === id);
  return container ? [{ id: container.id }] : [];
};

function announce(tasks: ReadonlyMap<string, { title: string }>): Announcements {
  const title = (id: string | number) => tasks.get(String(id))?.title ?? "The task";
  return {
    onDragStart: ({ active }) => `Picked up ${title(active.id)}.`,
    onDragOver: () => undefined,
    onDragEnd: ({ active }) => `Dropped ${title(active.id)}.`,
    onDragCancel: ({ active }) => `${title(active.id)} went back to its place.`,
  };
}
