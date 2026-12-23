import type { ReactNode } from "react";

type SectionProps = { title: string; note?: string | undefined; /** At the end of the line. */ action?: ReactNode; children: ReactNode };

/** Subtasks 2 of 4, and what is in it. The note is the quiet part of the title. */
export function Section({ title, note, action, children }: SectionProps) {
  return (
    <section aria-label={title} className="grid grid-cols-1 gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-section">
          {title}
          {note && <span className="font-normal text-muted-foreground tabular-nums"> {note}</span>}
        </h2>
        {action}
      </div>
      <div>{children}</div>
    </section>
  );
}

/** 2 of 4, or nothing when there are none. */
export const countOf = (done: number, total: number) => (total > 0 ? `${done} of ${total}` : undefined);
