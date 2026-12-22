import { cn } from "@/lib/cn";

/** The agent's mark. It turns slowly while the agent works. */
export function AgentMark({ working = false, className }: { working?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={cn("size-5 shrink-0 text-agent", className)}>
      <circle
        cx="10"
        cy="10"
        r="8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        pathLength="8"
        strokeDasharray="0.62 0.38"
        className={cn("origin-center", working && "animate-turn")}
      />
      <circle cx="10" cy="10" r="3" fill="currentColor" />
    </svg>
  );
}
