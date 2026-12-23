import { useQuery } from "@tanstack/react-query";
import { ChevronDown, FilePlus2, FileText, ListChecks, ListPlus, ListTree, MessageSquare, Pause, Pencil, Play, Search, Settings, Square, TriangleAlert, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { AgentRun, AgentStep, AiTool, Suggestion } from "@/api";
import { AgentMark } from "@/components/agent/agent-mark";
import { Button } from "@/components/ui/button";
import { suggestionsQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { formatSpent } from "@/features/time/totals";
import { cn } from "@/lib/cn";
import { isOpen } from "./agent-context";
import { nameOf } from "./describe";
import { ItemRow } from "./item-link";
import { useLiveText, useWorked } from "./live";
import { useAgentSettings } from "./model-chip";
import { Prose, SuggestionGroups } from "./suggestion-group";
import { useAsk, useSteer } from "./use-ask";

const none: Suggestion[] = [];

/** What it did with one request: how long it worked, what it says and what it suggests. */
export function RunView({ run }: { run: AgentRun }) {
  const live = useLiveText(run.id);
  // Asked for again when the number of steps changes, because a step can be a suggestion.
  const { data: suggestions = none } = useQuery(suggestionsQuery([run.id]));
  const waiting = suggestions.filter(({ state }) => state === "waiting");
  const text = run.answer || (isOpen(run) ? live : "");
  return (
    <div className="grid grid-cols-1 gap-3">
      <Worked run={run} />
      {text && (
        <div aria-live={run.answer ? undefined : "off"}>
          <Prose text={text} />
        </div>
      )}
      {run.problem && <Problem run={run} />}
      {waiting.length > 0 && <SuggestionGroups boxed suggestions={waiting} />}
      <Decided suggestions={suggestions} />
      <Controls run={run} />
    </div>
  );
}

const spent = (seconds: number) => (seconds < 60 ? `${seconds}s` : formatSpent(seconds));

/** “Worked for 32s”. It opens the steps. */
function Worked({ run }: { run: AgentRun }) {
  const seconds = useWorked(run);
  const [open, setOpen] = useState<boolean | null>(null);
  const shown = open ?? run.state === "running";
  const text = {
    queued: "Waiting for its turn",
    running: `Working for ${spent(seconds)}`,
    paused: `Paused after ${spent(seconds)}`,
    stopped: `Stopped after ${spent(seconds)}`,
    failed: `Stopped after ${spent(seconds)}`,
    done: `Worked for ${spent(seconds)}`,
  }[run.state];
  const { steps } = run;
  if (steps.length === 0) {
    return (
      <p className="flex min-h-7 items-center gap-2 text-muted-foreground tabular-nums">
        <AgentMark working={run.state === "running"} className="size-4" /> {text}
      </p>
    );
  }
  return (
    <div>
      <button
        type="button"
        aria-expanded={shown}
        onClick={() => setOpen(!shown)}
        className="-ml-1 flex h-7 items-center gap-2 rounded-md px-1 text-muted-foreground tabular-nums hover:text-foreground"
      >
        <AgentMark working={run.state === "running"} className="size-4" /> {text}
        <ChevronDown aria-hidden className={cn("size-3.5 transition-[rotate] duration-150", !shown && "-rotate-90")} />
      </button>
      {shown && (
        <ol aria-label="Steps" className="mt-1 grid grid-cols-1 border-l pl-2.5">
          {steps.map((step) => (
            <Step key={step.id} step={step} />
          ))}
        </ol>
      )}
    </div>
  );
}

const icons: Record<AiTool, LucideIcon> = {
  search: Search,
  list_tasks: ListTree,
  get_task: ListChecks,
  get_doc: FileText,
  create_task: ListPlus,
  update_task: Pencil,
  create_doc: FilePlus2,
  append_to_doc: FileText,
};

/** What a step did, in a few words. */
export function useStepText(): (step: AgentStep) => string {
  const { workspace } = useShell();
  return ({ tool, about, items, problem }) => {
    const [first] = items;
    const name = first ? nameOf(first, workspace) : about;
    if (problem !== null && tool === null) return "Tried a tool that does not exist";
    switch (tool) {
      case "search":
        return `Searched for “${about}”: ${items.length || "nothing"} found`;
      case "list_tasks":
        return items.length === 0 ? "Looked at the tasks, found none" : `Looked at ${items.length} ${items.length === 1 ? "task" : "tasks"}`;
      case "get_task":
      case "get_doc":
        return problem === null ? `Read ${name}` : `Could not read ${name || "an item"}`;
      case "create_task":
        return problem === null ? `Suggested the task ${about}` : "Could not suggest a task";
      case "update_task":
        return problem === null ? `Suggested a change to ${about}` : `Could not suggest a change${about && ` to ${about}`}`;
      case "create_doc":
        return problem === null ? `Suggested the doc ${about}` : "Could not suggest a doc";
      case "append_to_doc":
        return problem === null ? `Suggested text for ${about}` : `Could not suggest text${about && ` for ${about}`}`;
      default:
        return about;
    }
  };
}

function Step({ step }: { step: AgentStep }) {
  const [open, setOpen] = useState(false);
  const text = useStepText()(step);
  const Icon = step.problem === null ? (step.tool ? icons[step.tool] : MessageSquare) : TriangleAlert;
  const row = "flex min-h-7.5 w-full min-w-0 items-center gap-2 rounded-md px-1.5 text-left";
  const line = (
    <>
      <Icon aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
      <span title={text} className="min-w-0 flex-1 truncate">
        {text}
      </span>
    </>
  );
  const more = step.items.length > 0 || step.problem !== null;
  if (!more) return <li className={row}>{line}</li>;
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn(row, "hover:bg-accent")}>
        {line}
        <ChevronDown aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground transition-[rotate] duration-150", !open && "-rotate-90")} />
      </button>
      {open && (
        <div className="grid grid-cols-1 pb-1 pl-5.5 text-muted-foreground">
          {step.problem !== null && <p className="px-2 py-1 wrap-anywhere">{step.problem}</p>}
          {step.items.map((item) => (
            <ItemRow key={`${item.kind} ${item.id}`} item={item} />
          ))}
        </div>
      )}
    </li>
  );
}

function Problem({ run }: { run: AgentRun }) {
  const ask = useAsk();
  const settings = useAgentSettings();
  return (
    <div role="status" className="grid justify-items-start gap-2 rounded-lg border px-3 py-2.5">
      <p className="wrap-anywhere">
        {run.problem}
        {run.noTools && " It can still talk with you about what you write here."}
      </p>
      <div className="flex flex-wrap gap-2">
        {run.noTools && (
          <Button size="sm" onClick={() => void ask(run.request, { plain: true })}>
            <MessageSquare /> Chat without tools
          </Button>
        )}
        {run.state === "failed" && (
          <Button size="sm" variant={run.noTools ? "ghost" : "outline"} onClick={settings}>
            <Settings /> {run.noTools ? "Choose another model" : "Open Settings"}
          </Button>
        )}
      </div>
    </div>
  );
}

/** What I said about the suggestions of a run. */
function Decided({ suggestions }: { suggestions: readonly Suggestion[] }) {
  const approved = suggestions.filter(({ state }) => state === "approved").length;
  const rejected = suggestions.filter(({ state }) => state === "rejected").length;
  if (approved + rejected === 0) return null;
  return <p className="text-meta text-muted-foreground">You {[approved > 0 && `approved ${approved}`, rejected > 0 && `rejected ${rejected}`].filter(Boolean).join(" and ")}.</p>;
}

/** Pause, Stop and Continue, whichever make sense now. */
export function Controls({ run }: { run: AgentRun }) {
  const steer = useSteer();
  const { state } = run;
  if (state === "done" || (state === "failed" && run.noTools)) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {state === "running" && (
        <Button size="sm" onClick={() => steer(run.id, "pause")}>
          <Pause /> Pause
        </Button>
      )}
      {(state === "paused" || state === "stopped" || state === "failed") && (
        <Button size="sm" onClick={() => steer(run.id, "continue")}>
          <Play /> {state === "failed" && run.steps.length === 0 ? "Try again" : "Continue"}
        </Button>
      )}
      {isOpen(run) && (
        <Button size="sm" variant="ghost" onClick={() => steer(run.id, "stop")}>
          <Square /> {state === "queued" ? "Do not start" : "Stop"}
        </Button>
      )}
    </div>
  );
}
