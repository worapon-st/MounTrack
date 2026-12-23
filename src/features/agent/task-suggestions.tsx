import { ListPlus } from "lucide-react";
import type { Suggestion as Suggested } from "@/api";
import { AgentMark } from "@/components/agent/agent-mark";
import { Decide, SuggestedText, Suggestion, SuggestionChip } from "@/components/agent/suggestion";
import { useShell } from "@/features/shell/shell-context";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import { useAgent } from "./agent-context";
import { changesOf, groupSuggestions, type SuggestionGroup } from "./describe";
import { useStepText } from "./run-view";
import type { Ghost, Waiting } from "./waiting";

const none: Suggested[] = [];

/** Everything suggested for a task itself: its changes, and its new subtasks. */
export const suggestedFor = ({ tasks, subtasks }: Waiting, id: string): Suggested[] =>
  tasks.has(id) || subtasks.has(id) ? [...(tasks.get(id) ?? none), ...(subtasks.get(id) ?? none)] : none;

/** What is suggested for a task, small, on its card. Nothing when nothing is. */
export function TaskSuggestions({ taskId, className }: { taskId: string; className?: string }) {
  const { workspace } = useShell();
  const { waiting, running } = useAgent();
  const today = useToday();
  const own = suggestedFor(waiting, taskId);
  const working = running?.here?.id === taskId ? running : null;
  if (own.length === 0 && !working) return null;
  return (
    <div className={cn("grid grid-cols-1 gap-1.5", className)}>
      {groupSuggestions(own, workspace, today).map((group) => (
        <SmallGroup key={group.key} group={group} />
      ))}
      {working && <WorkingLine />}
    </div>
  );
}

/** One thing to decide on one line. */
export function SmallGroup({ group: { icon: Icon, title, short, suggestions } }: { group: SuggestionGroup }) {
  const { workspace } = useShell();
  const { approve, reject } = useAgent();
  const today = useToday();
  const old = suggestions.every(({ outOfDate }) => outOfDate !== null);
  const [first] = suggestions;
  const changes = first?.action.kind === "editTasks" ? changesOf(first, workspace, today) : [];
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
        {old ? (
          <span title={first?.outOfDate ?? undefined} className="flex min-w-0 items-center gap-1.5 text-meta text-muted-foreground">
            <AgentMark className="size-3.5" /> <span className="truncate">Suggestion out of date</span>
          </span>
        ) : changes.length > 0 ? (
          changes.map(({ name, to }) => (
            <SuggestionChip key={`${name} ${to}`}>
              <span className="sr-only">{name}: </span>
              {to}
            </SuggestionChip>
          ))
        ) : (
          <SuggestionChip icon={<Icon aria-hidden />}>{short}</SuggestionChip>
        )}
      </div>
      <Decide name={title} outOfDate={old ? (first?.outOfDate ?? "") : null} onApprove={() => approve(suggestions)} onReject={() => reject(suggestions)} />
    </div>
  );
}

/** What the agent does now, on the thing it does it for. */
export function WorkingLine({ className }: { className?: string }) {
  const { running } = useAgent();
  const textOf = useStepText();
  const step = running?.steps.at(-1);
  if (!running) return null;
  return (
    <p className={cn("flex min-w-0 items-center gap-1.5 text-meta text-muted-foreground tabular-nums", className)}>
      <AgentMark working className="size-3.5" />
      <span className="truncate">{step ? `Step ${running.steps.length}: ${textOf(step)}` : "Starting"}</span>
    </p>
  );
}

/** A whole task that is not there yet, at the end of its column. */
export function GhostCard({ ghost: { task, suggestion } }: { ghost: Ghost }) {
  const { workspace } = useShell();
  const { approve, reject } = useAgent();
  const today = useToday();
  return (
    <Suggestion role="group" aria-label={`Suggested task: ${task.title}`} title={suggestion.reason} className="grid grid-cols-1 gap-2 px-3 py-2.5">
      <SuggestedText className="font-medium wrap-anywhere">{task.title}</SuggestedText>
      {/* The buttons take the end of the last line of chips when they fit there. */}
      <div className="flex flex-wrap items-end justify-end gap-x-2 gap-y-1.5">
        <div className="mr-auto flex min-w-0 flex-wrap gap-1.5">
          <SuggestionChip>New task</SuggestionChip>
          {changesOf(suggestion, workspace, today).map(({ icon: Icon, name, to }) => (
            <SuggestionChip key={`${name} ${to}`} icon={<Icon aria-hidden />}>
              <span className="sr-only">{name}: </span>
              {to}
            </SuggestionChip>
          ))}
        </div>
        <Decide name={`new task ${task.title}`} onApprove={() => approve([suggestion])} onReject={() => reject([suggestion])} />
      </div>
    </Suggestion>
  );
}

/** The same on one line, for a list. */
export function GhostRow({ ghost: { task, suggestion }, className }: { ghost: Ghost; className?: string }) {
  const { workspace } = useShell();
  const { approve, reject } = useAgent();
  const today = useToday();
  return (
    <Suggestion title={suggestion.reason} className={cn("flex h-9.5 items-center gap-2.5 pr-2.5 pl-10.5", className)}>
      <SuggestedText className="flex min-w-0 flex-1 items-center gap-3">
        <ListPlus aria-hidden className="size-4.5 shrink-0 stroke-[1.75]" />
        <span className="truncate font-medium">{task.title}</span>
      </SuggestedText>
      <span className="flex min-w-0 shrink gap-1.5 overflow-hidden @max-xl:hidden">
        {changesOf(suggestion, workspace, today)
          .slice(0, 3)
          .map(({ icon: Icon, name, to }) => (
            <SuggestionChip key={`${name} ${to}`} icon={<Icon aria-hidden />}>
              <span className="sr-only">{name}: </span>
              {to}
            </SuggestionChip>
          ))}
      </span>
      <Decide name={`new task ${task.title}`} onApprove={() => approve([suggestion])} onReject={() => reject([suggestion])} />
    </Suggestion>
  );
}
