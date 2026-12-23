import type { ReactNode } from "react";

/** A quiet line: what it is on the left, the values on the right. */
export function PropertyRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start">
      <span aria-hidden className="py-1.75 text-muted-foreground">
        {label}
      </span>
      <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5">{children}</div>
    </div>
  );
}

/** For a chip in a row: no box until the pointer is on it. */
export const quietChip = "border-transparent bg-transparent px-2.5 hover:bg-muted";
