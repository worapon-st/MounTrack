import { Check, CircleDashed } from "lucide-react";
import { AgentButton, Decide, SuggestedText, Suggestion } from "@/components/agent/suggestion";
import { useAgent } from "./agent-context";

/** Approves the new subtasks of a task together. */
export function ApproveSubtasks({ taskId }: { taskId: string }) {
  const { waiting, approve } = useAgent();
  const own = (waiting.subtasks.get(taskId) ?? []).filter(({ outOfDate }) => outOfDate === null);
  if (own.length < 2) return null;
  return (
    <AgentButton size="sm" onClick={() => approve(own)}>
      <Check /> Approve all {own.length}
    </AgentButton>
  );
}

/** Subtasks that the agent would add, below the ones that are there. */
export function SuggestedSubtasks({ taskId }: { taskId: string }) {
  const { waiting, approve, reject } = useAgent();
  const own = waiting.subtasks.get(taskId) ?? [];
  if (own.length === 0) return null;
  return (
    <ul aria-label="Suggested subtasks" className="grid grid-cols-1 gap-1.5 py-1">
      {own.map((suggestion) => (
        <li key={suggestion.id}>
          <Suggestion title={suggestion.reason} className="flex min-h-9.5 items-center gap-2.5 py-1 pr-1.5 pl-2">
            <SuggestedText className="flex min-w-0 flex-1 items-center gap-2.5">
              <CircleDashed aria-hidden className="size-4.5 shrink-0 stroke-[1.75]" />
              <span className="min-w-0 wrap-anywhere">{suggestion.title}</span>
            </SuggestedText>
            <Decide name={suggestion.title} outOfDate={suggestion.outOfDate} onApprove={() => approve([suggestion])} onReject={() => reject([suggestion])} />
          </Suggestion>
        </li>
      ))}
    </ul>
  );
}
