import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { AgentRun } from "@/api";
import { AgentMark } from "@/components/agent/agent-mark";
import { AgentProgress } from "@/components/agent/suggestion";
import { IconButton } from "@/components/ui/icon-button";
import { useAgent } from "./agent-context";
import { openAgent } from "./panel-store";
import { Controls, useStepText } from "./run-view";

/** The one I put away. It comes back when the app starts again. */
let gone = "";

/** What the agent does in the background, on Today. Also what it did not finish, so I can let it go on. */
export function WorkingCard() {
  const { open, halted } = useAgent();
  const [dismissed, setDismissed] = useState(gone);
  const [first, ...more] = open;
  const left = halted.filter(({ id, updatedAt }) => dismissed !== `${id} ${updatedAt}`)[0];
  if (first) {
    const title = { running: "The agent is working", paused: "The agent is paused" }[first.state as string] ?? "The agent has a request waiting";
    return (
      <Card run={first} title={title}>
        <AgentProgress steps={first.steps.length} working={first.state === "running"} />
        {more.length > 0 && <p className="text-meta text-muted-foreground">{more.length === 1 ? "1 more request waits" : `${more.length} more requests wait`} for its turn.</p>}
      </Card>
    );
  }
  if (!left) return null;
  return (
    <Card
      run={left}
      title="The agent stopped"
      onDismiss={() => {
        gone = `${left.id} ${left.updatedAt}`;
        setDismissed(gone);
      }}
    />
  );
}

function Card({ run, title, onDismiss, children }: { run: AgentRun; title: string; onDismiss?: () => void; children?: ReactNode }) {
  const textOf = useStepText();
  const step = run.steps.at(-1);
  const line = run.problem ?? (step ? `Step ${run.steps.length}: ${textOf(step)}` : run.state === "running" ? "Starting" : "Waiting for its turn");
  return (
    <section aria-label={title}>
      <div className="flex items-center justify-between gap-3 pb-2.5">
        <h2 className="text-section">{title}</h2>
        {onDismiss && <IconButton icon={X} size="sm" label="Dismiss" onClick={onDismiss} />}
      </div>
      <div className="grid grid-cols-1 gap-3 rounded-lg border bg-card p-3.5">
        <div className="flex items-start gap-3">
          <AgentMark working={run.state === "running"} className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => openAgent({ conversation: run.conversation })}
              className="line-clamp-2 rounded-sm text-left font-medium wrap-anywhere underline-offset-4 hover:underline"
            >
              {run.request}
            </button>
            <p className="line-clamp-2 wrap-anywhere text-muted-foreground">{line}</p>
          </div>
        </div>
        {children}
        <Controls run={run} />
      </div>
    </section>
  );
}
