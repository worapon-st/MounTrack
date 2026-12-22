import { Check, X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { AgentMark } from "./agent-mark";

/** The only button that is blue: Approve, Keep and Send to agent. */
export function AgentButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      className={cn("border-transparent bg-agent text-agent-foreground hover:bg-agent/88", className)}
      {...props}
    />
  );
}

/** Marks anything the agent suggests, in the place it would go. */
export function Suggestion({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-lg border-[1.5px] border-dashed border-agent bg-agent-muted", className)}
      {...props}
    />
  );
}

export function SuggestionChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5.5 items-center gap-1 rounded-sm border-[1.5px] border-dashed border-agent bg-agent-muted px-1.5 text-meta font-medium text-agent">
      <AgentMark className="size-3.5" />
      {children}
    </span>
  );
}

/** One bar at the top of a view that holds suggestions. */
export function SuggestionBar(props: { count: number; onApproveAll: () => void; onRejectAll: () => void }) {
  return (
    <Suggestion className="flex min-h-11.5 flex-wrap items-center gap-x-2.5 gap-y-2 px-3.5 py-2">
      <AgentMark />
      <p className="min-w-60 flex-1">
        The agent suggests {props.count} {props.count === 1 ? "change" : "changes"}. Blue is a suggestion. It becomes a
        normal task when you approve it.
      </p>
      <div className="flex gap-2.5">
        <AgentButton size="sm" onClick={props.onApproveAll}>
          <Check /> Approve all
        </AgentButton>
        <Button size="sm" onClick={props.onRejectAll}>
          <X /> Reject all
        </Button>
      </div>
    </Suggestion>
  );
}
