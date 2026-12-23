import { ArrowUp, Check, X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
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

type SuggestionChipProps = { children: ReactNode; icon?: ReactNode; className?: string };

export function SuggestionChip({ children, icon = <AgentMark className="size-3.5" />, className }: SuggestionChipProps) {
  return (
    <span
      className={cn(
        "inline-flex min-h-5.5 max-w-full min-w-0 items-center gap-1 rounded-sm border-[1.5px] border-dashed border-agent bg-agent-muted px-1.5 text-meta font-medium text-agent [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
        className,
      )}
    >
      {icon}
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Words that the agent would add. */
export function SuggestedText({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("text-agent", className)} {...props} />;
}

/** A suggestion on a day of a timeline or a calendar. A click approves it. */
export function SuggestedBar({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "press flex min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-sm border-[1.5px] border-dashed border-agent bg-agent-muted px-1 text-meta font-medium whitespace-nowrap text-agent hover:bg-agent hover:text-agent-foreground [&_svg]:size-3.5 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

type DecideProps = {
  /** What it is about, for screen readers and the tooltip. */
  name: string;
  onApprove: () => void;
  onReject: () => void;
  /** Why it cannot be approved any more. */
  outOfDate?: string | null;
  className?: string;
};

/** A tick and a cross, where there is no room for words. */
export function Decide({ name, onApprove, onReject, outOfDate = null, className }: DecideProps) {
  return (
    // What is around it, such as a card, does not act on a click here.
    <span className={cn("flex shrink-0 gap-1.5", className)} onDoubleClick={(event) => event.stopPropagation()}>
      {outOfDate === null && (
        <IconButton icon={Check} size="sm" label={`Approve: ${name}`} onClick={onApprove} className="border-transparent bg-agent text-agent-foreground hover:bg-agent/88 hover:text-agent-foreground" />
      )}
      <IconButton icon={X} size="sm" variant="outline" label={outOfDate === null ? `Reject: ${name}` : `Dismiss: ${name}`} onClick={onReject} />
    </span>
  );
}

/** Sends a request to the agent. */
export function SendButton({ disabled = false }: { disabled?: boolean }) {
  return (
    <IconButton
      icon={ArrowUp}
      type="submit"
      label="Send to the agent"
      keys={["Enter"]}
      aria-disabled={disabled}
      className="border-transparent bg-agent text-agent-foreground hover:bg-agent/88 hover:text-agent-foreground aria-disabled:opacity-50"
    />
  );
}

/** One piece for every step so far, and one for the step that goes on now. */
export function AgentProgress({ steps, working }: { steps: number; working: boolean }) {
  const shown = Math.min(steps, 24);
  return (
    <span aria-hidden className="flex gap-1">
      {Array.from({ length: shown }, (_, index) => (
        <span key={index} className="h-1 flex-1 rounded-full bg-agent" />
      ))}
      <span className={cn("h-1 flex-1 rounded-full bg-agent/30", working && "animate-pulse")} />
    </span>
  );
}

/** A link in a small graph that is not there yet. */
export function SuggestedLine(props: ComponentProps<"line">) {
  return <line className="stroke-agent" strokeWidth={1.75} strokeDasharray="4 3" {...props} />;
}

/** One bar at the top of a view that holds suggestions. */
export function SuggestionBar(props: { count: number; onApproveAll: () => void; onRejectAll: () => void; className?: string }) {
  return (
    <Suggestion role="region" aria-label="Suggestions" className={cn("flex min-h-11.5 flex-wrap items-center gap-x-2.5 gap-y-2 px-3.5 py-2", props.className)}>
      <AgentMark />
      <p className="min-w-60 flex-1">
        The agent suggests {props.count} {props.count === 1 ? "change" : "changes"}. Blue is a suggestion. It becomes a
        normal task when you approve it.
      </p>
      <div className="flex gap-2.5">
        <AgentButton size="sm" onClick={props.onApproveAll}>
          <Check /> {props.count === 1 ? "Approve" : "Approve all"}
        </AgentButton>
        <Button size="sm" onClick={props.onRejectAll}>
          <X /> {props.count === 1 ? "Reject" : "Reject all"}
        </Button>
      </div>
    </Suggestion>
  );
}
