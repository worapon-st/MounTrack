import { AgentMark } from "@/components/agent/agent-mark";
import { SuggestedBar } from "@/components/agent/suggestion";
import { Popover } from "@/components/ui/popover";
import { formatFullDay } from "@/lib/calendar";
import { SuggestionGroups } from "./suggestion-group";
import type { Move } from "./waiting";

/** A task on the day it would go to. A click shows what is suggested, to approve or reject it. */
export function SuggestedDay({ move: { task, suggestions, isNew }, day }: { move: Move; day: string }) {
  return (
    <li className="min-w-0">
      <Popover
        label="Suggestion"
        trigger={
          <SuggestedBar aria-label={`Suggested: ${isNew ? "new task " : ""}${task.title} on ${formatFullDay(day)}`} title={task.title} className="h-6 w-full justify-start px-1.5 text-left font-normal">
            <AgentMark className="size-3.5" />
            <span className="truncate">{task.title}</span>
          </SuggestedBar>
        }
      >
        <div className="w-80 max-w-full px-3.5 [&_li]:border-0">
          <SuggestionGroups suggestions={suggestions} />
        </div>
      </Popover>
    </li>
  );
}
