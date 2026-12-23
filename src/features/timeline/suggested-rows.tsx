import { Check, X } from "lucide-react";
import { AgentMark } from "@/components/agent/agent-mark";
import { Decide, SuggestedBar, SuggestedText } from "@/components/agent/suggestion";
import { IconButton } from "@/components/ui/icon-button";
import { useAgent } from "@/features/agent/agent-context";
import type { Move } from "@/features/agent/waiting";
import { dayNumber, formatDue, formatRange } from "@/lib/calendar";
import { stretchOf } from "./days";

type Place = { first: number; day: number; side: number; today: string };

/** The days a task would have, in its own row. */
export function SuggestedStretch({ move: { task, suggestions }, first, day, side, today, alone = false }: Place & { move: Move; /** The row has its own way to reject. */ alone?: boolean }) {
  const { approve, reject } = useAgent();
  const at = stretchOf(task);
  if (!at) return null;
  const width = (dayNumber(at.to) - dayNumber(at.from) + 1) * day;
  const days = at.from === at.to ? formatDue(at.from, today) : formatRange(at.from, at.to, today);
  return (
    <span role="gridcell" className="absolute top-2.25 z-10 flex h-7 gap-1" style={{ left: side + (dayNumber(at.from) - first) * day }}>
      <SuggestedBar style={{ width }} title={`Approve: ${days}`} aria-label={`Approve: ${task.title}, ${days}`} onClick={() => approve(suggestions)}>
        {width >= 20 && <Check aria-hidden />}
        {width >= 80 && "Approve"}
      </SuggestedBar>
      {!alone && <IconButton icon={X} size="sm" variant="outline" label={`Reject: ${task.title}, ${days}`} onClick={() => reject(suggestions)} />}
    </span>
  );
}

/** A new task in a row of its own. */
export function GhostTimelineRow({ move, rowIndex, ...place }: Place & { move: Move; rowIndex: number }) {
  const { approve, reject } = useAgent();
  const { task, suggestions } = move;
  return (
    <div role="row" aria-rowindex={rowIndex} className="relative flex h-11.5 border-b">
      <span role="gridcell" style={{ width: place.side }} className="sticky left-0 z-20 -mb-px flex shrink-0 items-center gap-2.5 border-b bg-background pr-2 pl-1">
        <AgentMark className="size-4.5" />
        <SuggestedText title={task.title} className="min-w-0 flex-1 truncate">
          {task.title}
        </SuggestedText>
        <Decide name={`new task ${task.title}`} onApprove={() => approve(suggestions)} onReject={() => reject(suggestions)} />
      </span>
      <SuggestedStretch alone move={move} {...place} />
    </div>
  );
}
