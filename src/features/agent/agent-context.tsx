import { useQuery } from "@tanstack/react-query";
import { createContext, use, useMemo, type ReactNode } from "react";
import type { AgentRun, Suggestion } from "@/api";
import { toast } from "@/components/ui/toast";
import { recentRunsQuery, waitingQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { useAgentEvents } from "./live";
import { sortWaiting, type Waiting } from "./waiting";

interface Agent {
  waiting: Waiting;
  /** Runs that are not finished, the oldest first. */
  open: AgentRun[];
  /** The one that works now. */
  running: AgentRun | null;
  /** Newest runs that ended before they were finished, the last one first. */
  halted: AgentRun[];
  approve: (suggestions: readonly Suggestion[]) => void;
  reject: (suggestions: readonly Suggestion[]) => void;
}

const AgentContext = createContext<Agent | null>(null);
const none: Suggestion[] = [];
const noRuns: AgentRun[] = [];

/** What the agent suggests and does, for every view. */
export function AgentProvider({ children }: { children: ReactNode }) {
  const { workspace, run, undo } = useShell();
  useAgentEvents();
  const { data: all = none } = useQuery(waitingQuery);
  const { data: runs = noRuns } = useQuery(recentRunsQuery);
  const waiting = useMemo(() => sortWaiting(all, workspace), [all, workspace]);
  const open = useMemo(() => runs.filter(isOpen), [runs]);

  const decide = (kind: "approve" | "reject", chosen: readonly Suggestion[]) => {
    if (chosen.length === 0) return;
    run({ kind, ids: chosen.map(({ id }) => id) });
    const word = kind === "approve" ? "Approved" : "Rejected";
    // One that I approve is on screen where it was suggested. One that I reject is gone, so there is a way back.
    if (kind === "reject" || chosen.length > 1) {
      toast({ message: chosen.length === 1 ? `${word} the suggestion.` : `${word} ${chosen.length} suggestions.`, action: { label: "Undo", onSelect: undo } });
    }
  };
  const value: Agent = {
    waiting,
    open,
    halted: runs.filter(({ state, problem }) => state === "stopped" && problem !== null).reverse(),
    running: open.find(({ state }) => state === "running") ?? null,
    approve: (chosen) => decide("approve", chosen.filter(({ outOfDate }) => outOfDate === null)),
    reject: (chosen) => decide("reject", chosen),
  };
  return <AgentContext value={value}>{children}</AgentContext>;
}

export const isOpen = ({ state }: AgentRun) => state === "queued" || state === "running" || state === "paused";

export function useAgent(): Agent {
  const agent = use(AgentContext);
  if (!agent) throw new Error("useAgent needs the AgentProvider around it.");
  return agent;
}
