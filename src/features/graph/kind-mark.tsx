import { cn } from "@/lib/cn";
import type { NodeKind } from "./model";

/** The shape an item has in the graph. */
export function KindMark({ kind }: { kind: NodeKind }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2.5 shrink-0",
        kind === "doc" && "rounded-full bg-foreground",
        kind === "task" && "rounded-full border-2 border-foreground",
        kind === "tag" && "rounded-[0.1875rem] bg-muted-foreground",
      )}
    />
  );
}
