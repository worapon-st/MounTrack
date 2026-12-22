import { cn } from "@/lib/cn";

export type StatusShape = "todo" | "progress" | "review" | "done";

const shapes = {
  todo: { label: "To do", colour: "text-muted-foreground", filled: 0 },
  progress: { label: "In progress", colour: "text-progress", filled: 0.5 },
  review: { label: "Review", colour: "text-review", filled: 0.75 },
  done: { label: "Done", colour: "text-done", filled: 1 },
} as const;

/** A ring that fills as work moves on. The shape says it without the colour. */
export function StatusIcon({ status, className }: { status: StatusShape; className?: string }) {
  const { label, colour, filled } = shapes[status];
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label={label} className={cn("size-4 shrink-0 fill-none", colour, className)}>
      {filled === 1 ? (
        <>
          <circle cx="8" cy="8" r="7.25" fill="currentColor" />
          <path d="m5 8.2 2.1 2.1L11 6" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="stroke-background" />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="6.4" stroke="currentColor" strokeWidth="1.75" />
          <circle
            cx="8"
            cy="8"
            r="1.9"
            stroke="currentColor"
            strokeWidth="3.8"
            pathLength="1"
            strokeDasharray={`${filled} 1`}
            transform="rotate(-90 8 8)"
            className={filled === 0 ? "hidden" : undefined}
          />
        </>
      )}
    </svg>
  );
}
