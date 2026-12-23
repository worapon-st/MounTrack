import { CornerDownRight } from "lucide-react";
import type { AgentRun } from "@/api";
import { openAgent } from "@/features/agent/panel-store";
import { RunView } from "@/features/agent/run-view";
import { formatMoment, formatTime } from "@/lib/date";

/** What I asked the agent, between my notes, and what came of it. */
export function Request({ run }: { run: AgentRun }) {
  return (
    <li data-request={run.id} className="grid grid-cols-[1.125rem_minmax(0,1fr)_auto] gap-x-4.5 gap-y-2.5 px-3 py-2.5">
      <CornerDownRight aria-hidden className="mt-1 size-4.5 stroke-[1.75] text-muted-foreground" />
      <button
        type="button"
        title="Open the conversation"
        onClick={() => openAgent({ conversation: run.conversation })}
        className="rounded-sm text-left text-body leading-[1.55] whitespace-pre-line wrap-anywhere underline-offset-4 hover:underline"
      >
        {run.request}
      </button>
      <time dateTime={run.createdAt} title={formatMoment(run.createdAt)} className="mt-1 text-meta text-muted-foreground tabular-nums">
        {formatTime(run.createdAt)}
      </time>
      <div className="col-start-2 col-end-4 min-w-0">
        <RunView run={run} />
      </div>
    </li>
  );
}
