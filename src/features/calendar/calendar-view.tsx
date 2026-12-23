import { DndContext, DragOverlay, PointerSensor, pointerWithin, useSensor, useSensors } from "@dnd-kit/core";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useShell } from "@/features/shell/shell-context";
import { announceDrags } from "@/features/tasks/announce-drags";
import { TaskMenuArea } from "@/features/tasks/task-menu-area";
import { useNoKeys } from "@/features/tasks/use-no-keys";
import type { TasksProps } from "@/features/tasks/view-props";
import { cn } from "@/lib/cn";
import { CalendarBar } from "./calendar-bar";
import { DayCell } from "./day-cell";
import { DayTask, LiftedTask } from "./day-task";
import { putOn } from "./days";
import { MonthGrid } from "./month-grid";
import { Tray } from "./tray";
import type { Calendar, DayTasks } from "./use-calendar";

const nothing: ReadonlySet<string> = new Set();

type CalendarViewProps = Pick<TasksProps, "config" | "view"> & {
  calendar: Calendar;
  /** The list a task made on a day goes to. */
  newTaskList: () => string | null;
};

/** Tasks on the day they are due. Dragging one to another day changes its dates. */
export function CalendarView({ calendar, config, view, newTaskList }: CalendarViewProps) {
  const shell = useShell();
  const { workspace, run, setOverlay } = shell;
  const { today, span, weeks, without, tray } = calendar;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [drag, setDrag] = useState<{ id: string; ids: string[] } | null>(null);
  useNoKeys(drag !== null);
  const lifted = useMemo(() => (drag ? new Set(drag.ids) : nothing), [drag]);
  const held = drag && workspace.task.get(drag.id);

  function drop(on: string | null) {
    const action = drag && held && on !== null ? putOn(held, drag.ids, on || null) : null;
    setDrag(null);
    if (!action || !held) return;
    calendar.follow(held);
    run(action);
  }

  const taskOn = (compact: boolean) => (task: DayTasks["tasks"][number]) => (
    <DayTask
      key={task.id}
      task={task}
      workspace={workspace}
      view={view}
      show={config.show}
      today={today}
      compact={compact}
      lifted={lifted.has(task.id)}
    />
  );
  const cell = (of: DayTasks) => (
    <DayCell
      key={of.day}
      of={of}
      span={span}
      today={today}
      outside={span === "month" && of.day.slice(0, 7) !== calendar.day.slice(0, 7)}
      dragging={drag !== null}
      onMore={() => calendar.expand(of.day)}
      onAdd={() => setOverlay({ kind: "newTask", listId: newTaskList(), edits: [{ set: "due", to: of.day }] })}
    >
      {of.tasks.map(taskOn(span === "month"))}
    </DayCell>
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={announceDrags(workspace.task, "Hold Ctrl and press an arrow key to move a task to another day.")}
      onDragStart={({ active }) => setDrag({ id: String(active.id), ids: view.together(String(active.id)) })}
      onDragEnd={({ over }) => drop(over ? String(over.id).replace(/^day:/, "") : null)}
      onDragCancel={() => setDrag(null)}
    >
      <CalendarBar calendar={calendar} />
      <TaskMenuArea
        view={view}
        onRename={(id) => setOverlay({ kind: "rename", item: { kind: "task", id } })}
        className={cn("flex min-h-0 flex-1 gap-3 px-6", view.selected.size > 0 ? "pb-21" : "pb-6")}
      >
        <MonthGrid weeks={weeks} span={span} onRoom={calendar.onRoom} cell={cell} />
        {tray && (
          <Tray of={without} dragging={drag !== null} onMore={() => calendar.expand("")}>
            {without.tasks.map(taskOn(false))}
          </Tray>
        )}
      </TaskMenuArea>
      {createPortal(
        <DragOverlay dropAnimation={null}>{held && <LiftedTask task={held} workspace={workspace} count={drag.ids.length} />}</DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}
