import type { ReactNode } from "react";

type SectionProps = { title: string; done: number; total: number; children: ReactNode };

/** Subtasks 2 of 4, and what is in it. */
export function Section({ title, done, total, children }: SectionProps) {
  return (
    <section aria-label={title} className="grid grid-cols-1 gap-1.5">
      <h2 className="text-section">
        {title}
        {total > 0 && (
          <span className="font-normal text-muted-foreground tabular-nums">
            {" "}
            {done} of {total}
          </span>
        )}
      </h2>
      <div>{children}</div>
    </section>
  );
}
