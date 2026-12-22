import { cn } from "@/lib/cn";

export type Priority = "urgent" | "high" | "normal" | "low" | "none";

const levels = {
  urgent: { label: "Urgent", bars: 3 },
  high: { label: "High", bars: 3 },
  normal: { label: "Normal", bars: 2 },
  low: { label: "Low", bars: 1 },
  none: { label: "No priority", bars: 0 },
} as const;

/** Three bars that fill with priority, red when urgent. */
export function PriorityIcon({ priority, className }: { priority: Priority; className?: string }) {
  const { label, bars } = levels[priority];
  return (
    <svg
      viewBox="0 0 16 16"
      role="img"
      aria-label={label}
      className={cn("size-4 shrink-0", priority === "urgent" ? "fill-destructive" : "fill-foreground", className)}
    >
      {[5, 8.5, 12].map((height, index) => (
        <rect
          key={height}
          x={1.5 + index * 4.75}
          y={14 - height}
          width="3.5"
          height={height}
          rx="1"
          opacity={index < bars ? 1 : 0.3}
        />
      ))}
    </svg>
  );
}
