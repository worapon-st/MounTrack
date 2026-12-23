import { Box, ListPlus, Plus, Sun } from "lucide-react";
import { useMemo, useRef } from "react";
import { WaitingList } from "@/features/agent/waiting-list";
import { WorkingCard } from "@/features/agent/working-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/state";
import { useShown } from "@/components/ui/use-shown";
import { TodayCapture } from "@/features/capture/today-capture";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { useShell } from "@/features/shell/shell-context";
import { TaskPanel } from "@/features/task/task-panel";
import { BulkBar } from "@/features/tasks/bulk-bar";
import { useTaskView } from "@/features/tasks/use-task-view";
import { toDate } from "@/lib/calendar";
import { formatLongDay } from "@/lib/date";
import { useToday } from "@/lib/use-today";
import { useWidth } from "@/lib/use-width";
import { BackedUp } from "./backed-up";
import { TimeTracked } from "@/features/time/time-tracked";
import { DoToday } from "./do-today";
import { dueBy } from "./due-by";

/** What is due today or late, from every list. */
export function TodayPage() {
  const { workspace, setOverlay } = useShell();
  const today = useToday();
  const all = useMemo(() => dueBy(workspace, today), [workspace, today]);
  const { limit, more } = useShown(all.length, 50);
  const tasks = useMemo(() => all.slice(0, limit), [all, limit]);
  const columns = useMemo(() => [tasks.map((task) => task.id)], [tasks]);
  const view = useTaskView("today", columns);
  const content = useRef<HTMLDivElement>(null);
  const width = useWidth(content);
  useViewKeys({ newTaskList: () => workspace.task.get(view.current ?? "")?.listId ?? null });

  return (
    <>
      <main className="@container relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-background">
        <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-9 pt-6 pb-22">
          <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pb-5">
            <h1 className="text-task">{formatLongDay(toDate(today))}</h1>
            <span className="-mr-2.5">
              <BackedUp />
            </span>
          </header>
          <TodayCapture />
          <div className="grid max-w-300 grid-cols-1 gap-x-12 gap-y-10 @5xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div ref={content} className="min-w-0">
              <WaitingList />
              {all.length === 0 ? (
                <NothingDue />
              ) : (
                <section aria-label="Do today">
                  <div className="flex items-center justify-between gap-3 pb-2">
                    <h2 className="text-section">
                      Do today <span className="font-normal text-muted-foreground tabular-nums">{all.length}</span>
                    </h2>
                    <Button size="sm" onClick={() => setOverlay({ kind: "newTask", listId: null, edits: [{ set: "due", to: today }] })}>
                      <Plus /> New task
                    </Button>
                  </div>
                  <DoToday tasks={tasks} view={view} width={width} today={today} more={more} />
                </section>
              )}
            </div>
            <div className="grid min-w-0 grid-cols-1 content-start gap-10">
              <WorkingCard />
              {workspace.tasks.length > 0 && <TimeTracked today={today} />}
            </div>
          </div>
        </div>
        {view.selected.size > 0 && <BulkBar ids={[...view.selected]} onClear={view.clear} />}
      </main>
      {view.panel && workspace.task.has(view.panel) && <TaskPanel id={view.panel} onClose={view.closePanel} onStep={view.goTo} />}
    </>
  );
}

/** Either all is done, or there is nothing to do it with yet. */
function NothingDue() {
  const { workspace, open, setOverlay } = useShell();
  const today = useToday();
  const { spaces, lists } = workspace.structure;
  const [space] = spaces;
  if (!space) {
    return (
      <EmptyState
        icon={Sun}
        title="Nothing here yet"
        action={
          <Button variant="primary" onClick={() => setOverlay({ kind: "newSpace", name: "" })}>
            <Plus /> Create your first space
          </Button>
        }
      >
        A space is one part of your life, such as Work or Home. Tasks that are due show here every day.
      </EmptyState>
    );
  }
  if (lists.length === 0) {
    return (
      <EmptyState
        icon={Sun}
        title="Nothing here yet"
        action={
          <Button variant="primary" onClick={() => setOverlay({ kind: "newList", spaceId: space.id, folderId: null })}>
            <ListPlus /> Create your first list
          </Button>
        }
      >
        Tasks live in lists. The ones that are due show here every day.
      </EmptyState>
    );
  }
  return (
    <EmptyState
      icon={Sun}
      title="Nothing is due today"
      action={
        <div className="flex gap-2.5">
          <Button variant="primary" onClick={() => setOverlay({ kind: "newTask", listId: null, edits: [{ set: "due", to: today }] })}>
            <Plus /> New task for today
          </Button>
          <Button onClick={() => open({ kind: "projects" })}>
            <Box /> Open Projects
          </Button>
        </div>
      }
    >
      Tasks show here on the day they are due, and stay until they are done.
    </EmptyState>
  );
}
