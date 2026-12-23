import { Ellipsis, Star } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Task } from "@/api";
import { AgentBar } from "@/features/agent/agent-bar";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { isFavourite, toggleFavourite } from "@/features/places/place-menu";
import { MissingPage } from "@/features/project/missing-page";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { useShell } from "@/features/shell/shell-context";
import { replaceTab } from "@/features/tabs/tabs";
import { taskMenu } from "@/features/tasks/task-menu";
import { cn } from "@/lib/cn";
import { TaskDetail } from "./task-detail";
import { TaskPlace, TaskSteps, useBeside } from "./task-header";

/** One task in its own tab. */
export function TaskPage({ id }: { id: string }) {
  const task = useShell().workspace.task.get(id);
  return task ? <OpenTask key={id} task={task} /> : <MissingPage kind="task" />;
}

function OpenTask({ task }: { task: Task }) {
  const shell = useShell();
  const { id } = task;
  const page = useRef<HTMLElement>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const { previous, next } = useBeside(id);
  const starred = isFavourite(shell, { kind: "task", id });
  const goTo = (other: string) => shell.changeTabs((open) => replaceTab(open, { kind: "task", id: other }));

  // Going to the next task takes the focused arrow away. Tab then starts here, not at the top of the window.
  useEffect(() => {
    if (document.activeElement === document.body) page.current?.focus({ preventScroll: true });
  }, []);

  useViewKeys({
    targets: () => [id],
    newTaskList: () => task.listId,
    step: (by) => {
      const beside = by > 0 ? next : previous;
      if (beside) goTo(beside);
    },
    rename: () => {
      title.current?.focus();
      title.current?.select();
    },
  });

  return (
    <main
      ref={page}
      tabIndex={-1}
      className="scroll-quiet @container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto rounded-xl border bg-background outline-none"
    >
      <header className="sticky top-0 z-10 flex min-h-16 shrink-0 items-center justify-between gap-4 bg-background px-7 py-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <TaskPlace task={task} />
          <IconButton
            icon={Star}
            size="sm"
            label={starred ? "Remove from favourites" : "Add to favourites"}
            aria-pressed={starred}
            className={cn(starred && "[&_svg]:fill-progress [&_svg]:text-progress")}
            onClick={() => toggleFavourite(shell, { kind: "task", id })}
          />
        </div>
        <TaskSteps id={id} onStep={goTo}>
          <Menu
            label={task.title}
            items={taskMenu(shell, { ids: [id] })}
            trigger={<IconButton icon={Ellipsis} size="sm" label="More" />}
          />
        </TaskSteps>
      </header>
      <div className="w-full max-w-189 px-12 pt-1 pb-12 @max-2xl:px-7">
        <TaskDetail task={task} titleRef={title} />
      </div>
      <AgentBar sticky placeholder="Ask what is missing, or have this split into steps" />
    </main>
  );
}
