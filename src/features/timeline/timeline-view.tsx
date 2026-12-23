import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import type { Action } from "@/api";
import { shift } from "@/features/calendar/days";
import { useShell } from "@/features/shell/shell-context";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { GroupMark } from "@/features/tasks/group-mark";
import { TaskMenuArea } from "@/features/tasks/task-menu-area";
import { useNoKeys } from "@/features/tasks/use-no-keys";
import type { TasksProps } from "@/features/tasks/view-props";
import { addDays, dayNumber } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import { useWidth } from "@/lib/use-width";
import { during } from "./bar";
import { dayWidth, marks, rangeOf, resize, setStretch, stretchOf, type Box } from "./days";
import { Lines } from "./lines";
import { GhostTimelineRow, SuggestedStretch } from "./suggested-rows";
import { TimelineBar } from "./timeline-bar";
import { TimelineHeader } from "./timeline-header";
import { TimelineRow } from "./timeline-row";
import { useBarDrag, type Drag } from "./use-bar-drag";
import { useTimeScroll } from "./use-time-scroll";
import type { Timeline } from "./use-timeline";

type TimelineViewProps = Pick<TasksProps, "config" | "view"> & {
  timeline: Timeline;
  folded: ReadonlySet<string>;
  onFold: (group: string) => void;
};

const HEADER = 52;
const heights = { group: 44, task: 46, ghost: 46 };
/** Room to scroll the last rows free of the bar for selected tasks. */
const BAR = 88;

const dayAt = (number: number) => addDays("1970-01-01", number);

/** Tasks as bars over the days, with lines to what has to wait. Only what is in sight is drawn. */
export function TimelineView({ timeline, config, view, folded, onFold }: TimelineViewProps) {
  const { workspace, run, setOverlay } = useShell();
  const today = useToday();
  const { lines, moves, zoom } = timeline;
  const scroller = useRef<HTMLDivElement>(null);
  const width = useWidth(scroller);
  const side = width < 700 ? 176 : 250;
  const day = dayWidth[zoom];
  const { first, days } = useMemo(
    () =>
      rangeOf(
        [...lines.flatMap((line) => (line.kind === "task" ? [line.task] : line.kind === "ghost" ? [line.move.task] : [])), ...[...moves.values()].map(({ task }) => task)],
        today,
      ),
    [lines, moves, today],
  );
  const time = useTimeScroll({ scroller, timeline, first, track: width - side, today });
  useViewKeys({ page: time.page, now: time.now });

  const { drag, begin } = useBarDrag({ scroller, day, side, onDrop: drop });
  useNoKeys(drag !== null);
  function drop(done: Drag) {
    const task = workspace.task.get(done.id);
    const action = task && actionOf(done, task);
    if (!action) return;
    // The row can get another place, which costs it the focus.
    view.askFocus();
    run(action);
  }
  function actionOf(done: Drag, task: Parameters<typeof resize>[0]): Action | null {
    switch (done.kind) {
      case "bar":
        if (done.grip !== "move") return resize(task, done.grip, done.days);
        return done.days === 0 ? null : shift(done.ids, done.days);
      case "draw":
        return setStretch(task, { from: dayAt(first + done.from), to: dayAt(first + done.to) });
      case "link":
        return done.over ? { kind: "editTasks", ids: [done.over], edits: [{ set: "addBlocker", to: done.id }] } : null;
    }
  }

  const { rows, tops, end } = useMemo(() => {
    const rows = new Map<string, number>();
    const tops: number[] = [];
    let top = 0;
    lines.forEach((line, index) => {
      if (line.kind === "task") rows.set(line.task.id, index);
      tops.push(top);
      top += heights[line.kind];
    });
    return { rows, tops, end: top };
  }, [lines]);

  // eslint-disable-next-line react-hooks/incompatible-library -- nothing here is memoised by hand on what it returns.
  const virtual = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scroller.current,
    estimateSize: (index) => heights[lines[index]?.kind ?? "task"],
    getItemKey: (index) => {
      const line = lines[index];
      return line?.kind === "task" ? line.task.id : line?.kind === "ghost" ? line.move.task.id : `group ${line?.group.id}`;
    },
    overscan: 8,
    scrollMargin: HEADER,
    scrollPaddingStart: HEADER,
    scrollPaddingEnd: view.selected.size > 0 ? BAR : 12,
    paddingEnd: BAR,
  });
  useEffect(() => virtual.measure(), [lines, virtual]);

  // The task in focus stays in sight, also when its dates change and its row goes elsewhere.
  const current = workspace.task.get(view.current ?? "");
  const wanted = current ? `${current.id} ${current.startDate} ${current.dueDate}` : null;
  const followed = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (followed.current === wanted || width === 0) return;
    const opening = followed.current === undefined;
    followed.current = wanted;
    const row = rows.get(current?.id ?? "");
    if (!current || row === undefined) return;
    virtual.scrollToIndex(row);
    const at = stretchOf(current);
    if (at && !opening) time.reveal(at);
  });

  const items = virtual.getVirtualItems();
  const atOf = (id: string) => {
    const task = workspace.task.get(id);
    return task ? during(drag, id, stretchOf(task), (index) => dayAt(first + index)) : null;
  };
  const boxOf = (id: string): Box | null => {
    const at = atOf(id);
    if (!at) return null;
    const left = side + (dayNumber(at.from) - first) * day;
    return { left, right: side + (dayNumber(at.to) - first + 1) * day, y: (tops[rows.get(id) ?? 0] ?? 0) + heights.task / 2 };
  };

  const { seen } = time;
  const around = Math.ceil(400 / day);
  const named = { from: dayAt(first + seen.from - around), to: dayAt(first + seen.to + around) };
  const hint =
    lines.length === 0
      ? "Nothing to plan here yet. Press C to add a task."
      : lines.every((line) => line.kind === "group" || stretchOf(line.kind === "task" ? line.task : line.move.task) === null)
        ? "Nothing has a date yet. Drag over the days of a task to plan it."
        : null;

  return (
    <>
      <TimelineBar
        days={{ from: dayAt(first + seen.from), to: dayAt(first + seen.to) }}
        today={today}
        zoom={zoom}
        onZoom={time.setZoom}
        onPage={time.page}
        onToday={time.now}
        hint={hint}
      />
      <div
        role="grid"
        aria-label="Timeline"
        aria-rowcount={lines.length + 1}
        aria-multiselectable
        className="flex min-h-0 flex-1 flex-col px-6"
      >
        <div
          ref={scroller}
          role="presentation"
          onScroll={time.onScroll}
          className={cn("scroll-quiet min-h-0 flex-1 overflow-auto", drag && "**:cursor-grabbing")}
        >
          <div role="presentation" style={{ width: side + days * day }}>
            <TimelineHeader zoom={zoom} days={named} first={first} day={day} side={side} today={today} />
            <TaskMenuArea view={view} onRename={(id) => setOverlay({ kind: "rename", item: { kind: "task", id } })}>
              <div role="rowgroup" className="relative" style={{ height: virtual.getTotalSize() }}>
                <div aria-hidden>
                  {lines.length > 0 && (
                    <span
                      className="absolute top-0 rounded-b-md bg-accent/60"
                      // Below the last row nothing hides it when it is scrolled away.
                      style={{
                        left: side + (dayNumber(today) - first) * day,
                        width: day,
                        height: end + (dayNumber(today) - first < seen.from ? 0 : 24),
                      }}
                    />
                  )}
                  {zoom !== "day" &&
                    marks(zoom, named.from, named.to).map((mark) => (
                      <span
                        key={mark.day}
                        className="absolute top-0 w-px bg-border"
                        style={{ left: side + (dayNumber(mark.day) - first) * day, height: end }}
                      />
                    ))}
                </div>
                {items.map(({ key, index, start }) => {
                  const line = lines[index];
                  if (!line) return null;
                  const group = line.kind === "group" ? line.group : null;
                  const task = line.kind === "task" ? line.task : null;
                  const move = task && moves.get(task.id);
                  const place = { first, day, side, today };
                  return (
                    // Placed with top, because a transform would put each row and its bars on a layer of their own.
                    <div key={key} role="presentation" className="absolute inset-x-0" style={{ top: start - HEADER }}>
                      {group && (
                        <div role="row" aria-rowindex={index + 2} className="flex h-11 items-end border-b pb-1">
                          <span role="gridcell" style={{ maxWidth: width }} className="sticky left-0 z-20 flex bg-background">
                            <button
                              type="button"
                              aria-expanded={!folded.has(group.id)}
                              onClick={() => onFold(group.id)}
                              className="flex h-8 min-w-0 items-center gap-2 rounded-md px-1.5 font-medium transition-colors duration-150 -outline-offset-2 hover:bg-muted"
                            >
                              <ChevronDown
                                aria-hidden
                                className={cn(
                                  "size-3.5 shrink-0 text-muted-foreground transition-[rotate] duration-150",
                                  folded.has(group.id) && "-rotate-90",
                                )}
                              />
                              <GroupMark group={group} workspace={workspace} />
                              <span className="truncate">{group.name}</span>
                              <span className="font-normal text-muted-foreground tabular-nums">{group.tasks.length}</span>
                            </button>
                          </span>
                        </div>
                      )}
                      {line.kind === "ghost" && <GhostTimelineRow move={line.move} rowIndex={index + 2} {...place} />}
                      {task && (
                        <TimelineRow
                          suggested={move && <SuggestedStretch move={move} {...place} />}
                          task={task}
                          at={atOf(task.id)}
                          workspace={workspace}
                          view={view}
                          show={config.show}
                          today={today}
                          rowIndex={index + 2}
                          first={first}
                          day={day}
                          side={side}
                          seen={seen}
                          drag={drag}
                          onGrab={begin}
                          onFind={() => {
                            const at = stretchOf(task);
                            if (at) time.reveal(at);
                          }}
                        />
                      )}
                    </div>
                  );
                })}
                <Lines
                  rows={rows}
                  boxOf={boxOf}
                  workspace={workspace}
                  top={(items[0]?.start ?? HEADER) - HEADER}
                  bottom={(items.at(-1)?.end ?? HEADER) - HEADER}
                  current={view.current}
                  drag={drag?.kind === "link" ? { ...drag, x: drag.x + side, y: drag.y - HEADER } : null}
                />
              </div>
            </TaskMenuArea>
          </div>
        </div>
      </div>
    </>
  );
}
