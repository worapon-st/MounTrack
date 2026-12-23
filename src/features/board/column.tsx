import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { useDroppable } from "@dnd-kit/core";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { GhostCard } from "@/features/agent/task-suggestions";
import type { Ghost } from "@/features/agent/waiting";
import type { Workspace } from "@/features/data/workspace";
import { GroupMark } from "@/features/tasks/group-mark";
import type { TaskView } from "@/features/tasks/use-task-view";
import type { Group } from "@/features/views/arrange";
import { cn } from "@/lib/cn";
import { Card } from "./card";
import type { DropTarget } from "./drop-target";
import { QuickAdd } from "./quick-add";

type ColumnProps = {
  group: Group;
  /** Tasks that the agent would add here. */
  ghosts: readonly Ghost[];
  listId: string;
  inOneList: boolean;
  workspace: Workspace;
  view: TaskView;
  show: string[];
  today: string;
  /** The cards in the air, if any. */
  lifted: ReadonlySet<string>;
  /** Where in this column they would land. */
  target: DropTarget | null;
  /** What orders the cards, when that is not me. */
  sortedBy: string | null;
  /** Shown when there are no cards. */
  emptyText: string;
  /** The mouse button is down. Scrolling then would pull a card away from under it. */
  pointing: RefObject<boolean>;
};

const GAP = 8;

/** One group of the board. Only the cards on screen exist, so thousands are as quick as ten. */
export function Column({ group, ghosts, listId, inOneList, workspace, view, show, today, lifted, target, sortedBy, emptyText, pointing }: ColumnProps) {
  const { tasks } = group;
  const { current } = view;
  const section = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const { setNodeRef } = useDroppable({ id: group.id });
  const [added, setAdded] = useState<string | null>(null);

  const at = current === null ? -1 : tasks.findIndex((task) => task.id === current);
  // The current card and the ones in the air stay when they scroll away, or the focus and the drag would be lost.
  const kept = lifted.size > 0 ? tasks.flatMap((task, index) => (lifted.has(task.id) ? [index] : [])) : [];
  if (at >= 0) kept.push(at);
  // The same function for the same cards: with a new one the virtualiser works out every place again.
  const getItemKey = useCallback((index: number) => tasks[index]?.id ?? index, [tasks]);
  // eslint-disable-next-line react-hooks/incompatible-library -- nothing here is memoised by a compiler
  const virtual = useVirtualizer({
    count: tasks.length,
    getScrollElement: () => scroller.current,
    getItemKey,
    estimateSize: () => 72,
    gap: GAP,
    overscan: 5,
    // The list starts 4px down, and a card that is scrolled to keeps 6px from the edge.
    scrollPaddingStart: 2,
    scrollPaddingEnd: 10,
    rangeExtractor: (range) => [...new Set([...defaultRangeExtractor(range), ...kept])].sort((a, b) => a - b),
  });

  useEffect(() => {
    if (at < 0 || pointing.current) return;
    section.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    // Unlike the browser's own way, this corrects itself when the cards on the way turn out taller than expected.
    virtual.scrollToIndex(at);
  }, [at, current, pointing, virtual]);

  const newest = added === null ? -1 : tasks.findIndex((task) => task.id === added);
  useEffect(() => {
    if (newest >= 0) virtual.scrollToIndex(newest);
  }, [newest, virtual]);

  const headingId = `column-${group.id}`;
  return (
    <section
      ref={section}
      data-column={group.id}
      aria-labelledby={headingId}
      className={cn(
        "flex max-w-120 min-w-60 flex-1 flex-col rounded-lg bg-muted outline-2 -outline-offset-2 outline-transparent",
        target && sortedBy && "outline-foreground",
      )}
    >
      <h2 id={headingId} className="flex shrink-0 items-center gap-2 px-3.5 pt-3 pb-2.5 text-ui">
        <GroupMark group={group} workspace={workspace} />
        <span className="truncate" title={group.name}>
          {group.name}
        </span>
        <span className="font-normal text-muted-foreground tabular-nums">
          {tasks.length}
          <span className="sr-only"> {tasks.length === 1 ? "task" : "tasks"}</span>
        </span>
      </h2>
      <div ref={scroller} className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-2.5 pt-1">
        <div ref={setNodeRef} data-cards className="relative min-h-full">
          {tasks.length === 0 && ghosts.length === 0 && <p className="px-3 py-2 text-muted-foreground">{emptyText}</p>}
          <ul style={{ height: virtual.getTotalSize() }} className={cn(lifted.size > 0 && "pointer-events-none")}>
            {virtual.getVirtualItems().map(({ key, index, start }) => {
              const task = tasks[index];
              return (
                task && (
                  <Card
                    key={key}
                    task={task}
                    workspace={workspace}
                    view={view}
                    show={show}
                    today={today}
                    lifted={lifted.has(task.id)}
                    index={index}
                    measure={virtual.measureElement}
                    top={start}
                  />
                )
              );
            })}
          </ul>
          {ghosts.length > 0 && (
            <ul aria-label="Suggested tasks" className={cn("grid grid-cols-1 gap-2", tasks.length > 0 && "pt-2")}>
              {ghosts.map((ghost) => (
                <li key={ghost.task.id}>
                  <GhostCard ghost={ghost} />
                </li>
              ))}
            </ul>
          )}
          {target && !sortedBy && (
            <div
              aria-hidden
              data-drop-line
              style={{ top: target.y }}
              className="pointer-events-none absolute inset-x-0 h-0.5 -translate-y-1/2 rounded-full bg-foreground"
            />
          )}
        </div>
      </div>
      <div className="shrink-0 px-2.5 pt-2 pb-2.5">
        {target && sortedBy ? (
          <p className="flex min-h-8.5 items-center px-3 text-meta text-muted-foreground">Sorted by {sortedBy}, so it finds its own place.</p>
        ) : (
          <QuickAdd group={group} listId={listId} inOneList={inOneList} onAdded={setAdded} />
        )}
      </div>
    </section>
  );
}
