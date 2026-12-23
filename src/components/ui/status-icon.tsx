import { cn } from "@/lib/cn";

export type StatusShape = "todo" | "progress" | "review" | "done" | "cancelled";
export type StatusTone = "muted" | "progress" | "review" | "done";

const shapes: Record<StatusShape, { label: string; tone: StatusTone; filled: number }> = {
  todo: { label: "To do", tone: "muted", filled: 0 },
  progress: { label: "In progress", tone: "progress", filled: 0.5 },
  review: { label: "Review", tone: "review", filled: 0.75 },
  done: { label: "Done", tone: "done", filled: 1 },
  cancelled: { label: "Cancelled", tone: "muted", filled: 1 },
};

const colours: Record<StatusTone, string> = {
  muted: "text-muted-foreground",
  progress: "text-progress",
  review: "text-review",
  done: "text-done",
};

const check = "m5 8.2 2.1 2.1L11 6";
const cross = "m5.6 5.6 4.8 4.8m0-4.8-4.8 4.8";

/** One of the known shapes, or a ring filled by any part from 0 to 1 for a status of my own. */
type StatusIconProps = { className?: string } & (
  | { status: StatusShape; label?: string; filled?: never; tone?: never }
  | { status?: never; label: string; filled: number; tone: StatusTone }
);

/** A ring that fills as work moves on. The shape says it without the colour. */
export function StatusIcon({ className, ...props }: StatusIconProps) {
  const { label, tone, filled } = props.status ? { ...shapes[props.status], ...(props.label && { label: props.label }) } : props;
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label={label} className={cn("size-4 shrink-0 fill-none", colours[tone], className)}>
      {filled >= 1 ? (
        <>
          <circle cx="8" cy="8" r="7.25" fill="currentColor" />
          <path
            d={props.status === "cancelled" ? cross : check}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-background"
          />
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
