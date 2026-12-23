import { Clock, ListChecks, ListPlus, Waypoints } from "lucide-react";
import { useState, type Ref } from "react";
import type { Task } from "@/api";
import { useAgent } from "@/features/agent/agent-context";
import { SuggestionGroups } from "@/features/agent/suggestion-group";
import { WorkingLine } from "@/features/agent/task-suggestions";
import { Button } from "@/components/ui/button";
import { ErrorState, Loading } from "@/components/ui/state";
import { useTaskDetail } from "@/features/data/queries";
import { linkCount, LinkedFrom, useBacklinks } from "@/features/docs/linked-from";
import { useShell } from "@/features/shell/shell-context";
import { TimeSection } from "@/features/time/time-section";
import { cn } from "@/lib/cn";
import { Activity } from "./activity";
import { Checklist } from "./checklist";
import { Dependencies, hasDependencies } from "./dependencies";
import { Description } from "./description";
import { InlineText } from "./inline-text";
import { Subtasks } from "./subtasks";
import { TaskChips } from "./task-chips";
import { TaskFields } from "./task-fields";
import { useEditTask } from "./use-changes";

type TaskDetailProps = {
  task: Task;
  /** In the panel beside a view, where there is less room. */
  narrow?: boolean;
  titleRef?: Ref<HTMLTextAreaElement>;
};

/** Everything about one task. The panel and the page both show it. */
export function TaskDetail({ task, narrow = false, titleRef }: TaskDetailProps) {
  const { workspace, setOverlay } = useShell();
  const { waiting, running } = useAgent();
  const edit = useEditTask(task.id);
  const { data: detail, error, refetch } = useTaskDetail(task.id);
  /** A part that is empty shows after it was asked for. */
  const [opened, setOpened] = useState<"subtasks" | "checklist" | "time" | null>(null);
  const hasSubtasks = task.parentId === null && (workspace.subtasks.has(task.id) || waiting.subtasks.has(task.id) || opened === "subtasks");
  const hasChecklist = (detail?.checklist.length ?? 0) > 0 || opened === "checklist";
  const hasTime = (detail?.time.length ?? 0) > 0 || opened === "time";
  const linked = hasDependencies(workspace, task);
  const canHaveSubtasks = task.parentId === null && !hasSubtasks;

  return (
    <div className={cn("grid grid-cols-1", narrow ? "gap-4.5" : "gap-5")}>
      <div className={cn("grid grid-cols-1", narrow ? "gap-3.5" : "gap-5")}>
        <h1 className="sr-only">{task.title}</h1>
        <InlineText
          ref={titleRef}
          label="Title"
          value={task.title}
          required="Give the task a title."
          onSave={(to) => edit({ set: "title", to })}
          className={cn("font-semibold", narrow ? "text-page" : "text-task")}
        />
        <TaskChips task={task} />
        {waiting.tasks.has(task.id) && <SuggestionGroups boxed suggestions={waiting.tasks.get(task.id) ?? []} />}
        {running?.here?.id === task.id && <WorkingLine />}
      </div>
      <TaskFields task={task} />
      {detail ? (
        <Description taskId={task.id} value={detail.description} />
      ) : error ? (
        <ErrorState title="The rest of this task did not load" message={error.message} onRetry={() => void refetch()} />
      ) : (
        <Loading label="Opening the task" />
      )}
      {hasSubtasks && <Subtasks task={task} autoFocus={opened === "subtasks"} />}
      {detail && hasChecklist && <Checklist taskId={task.id} items={detail.checklist} autoFocus={opened === "checklist"} />}
      {detail && hasTime && <TimeSection task={task} entries={detail.time} opened={opened === "time" && detail.time.length === 0} />}
      <Dependencies task={task} />
      {detail && (canHaveSubtasks || !hasChecklist || !hasTime || !linked) && (
        <div className="-ml-2.5 flex flex-wrap gap-1">
          {canHaveSubtasks && (
            <Button variant="ghost" size="sm" onClick={() => setOpened("subtasks")}>
              <ListPlus /> Add a subtask
            </Button>
          )}
          {!hasChecklist && (
            <Button variant="ghost" size="sm" onClick={() => setOpened("checklist")}>
              <ListChecks /> Add a checklist
            </Button>
          )}
          {!hasTime && (
            <Button variant="ghost" size="sm" onClick={() => setOpened("time")}>
              <Clock /> Add time
            </Button>
          )}
          {!linked && (
            <Button variant="ghost" size="sm" onClick={() => setOverlay({ kind: "pick", property: "blockedBy", ids: [task.id] })}>
              <Waypoints /> Add a dependency
            </Button>
          )}
        </div>
      )}
      <LinksHere task={task} />
      <Activity taskId={task.id} />
    </div>
  );
}

/** Nothing at all until something links here. */
function LinksHere({ task }: { task: Task }) {
  const links = useBacklinks({ kind: "task", id: task.id });
  if (!links || links.length === 0) return null;
  return (
    <section>
      <h2 className="pb-1 text-section">{linkCount(links.length)}</h2>
      <LinkedFrom links={links} />
    </section>
  );
}
