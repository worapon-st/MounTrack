import { ArrowDown, ArrowUp } from "lucide-react";
import type { Sort } from "@/api";
import type { ViewProperty } from "@/features/views/properties";
import { cn } from "@/lib/cn";

type ListHeaderProps = {
  title: ViewProperty | undefined;
  columns: ViewProperty[];
  /** Chosen, but there is no room for them now. */
  hidden: ViewProperty[];
  template: string;
  sort: Sort | null;
  onSort: (sort: Sort | null) => void;
};

/** The names of the columns. A click sorts, a second one turns it around, a third goes back to my own order. */
export function ListHeader({ title, columns, hidden, template, sort, onSort }: ListHeaderProps) {
  const next = (by: string): Sort | null => {
    if (sort?.by !== by) return { by, descending: false };
    return sort.descending ? null : { by, descending: true };
  };
  const cell = ({ by, name }: ViewProperty, padding: string) => {
    const on = sort?.by === by;
    const Arrow = sort?.descending ? ArrowDown : ArrowUp;
    return (
      <span key={by} role="columnheader" aria-sort={on ? (sort.descending ? "descending" : "ascending") : "none"} className="min-w-0">
        <button
          type="button"
          onClick={() => onSort(next(by))}
          className={cn(
            "flex h-7 max-w-full min-w-0 items-center gap-1 rounded-md -outline-offset-2 transition-colors duration-150 hover:text-foreground",
            padding,
            on && "text-foreground",
          )}
        >
          <span className="truncate">{name}</span>
          {on && <Arrow aria-hidden className="size-3.5 shrink-0" />}
        </button>
      </span>
    );
  };
  return (
    <div
      role="row"
      aria-rowindex={1}
      style={{ gridTemplateColumns: template }}
      className="sticky top-0 z-10 grid h-9 items-center border-b bg-background px-2 text-meta text-muted-foreground"
    >
      <span role="columnheader" className="col-span-2">
        <span className="sr-only">Selected and status</span>
      </span>
      {title && cell(title, "px-1")}
      {columns.map((property) => cell(property, "px-2"))}
      {hidden.length > 0 && (
        <span role="columnheader" className="sr-only">
          No room for {hidden.map((property) => property.name).join(", ")}
        </span>
      )}
    </div>
  );
}
