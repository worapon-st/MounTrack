import { ArrowDown, ArrowUp } from "lucide-react";
import type { ItemRef } from "@/api";
import type { MenuItem } from "@/components/ui/menu";
import type { Shell } from "@/features/shell/shell-context";

/** Move up and Move down, for an item among others of its kind. */
export function orderItems(run: Shell["run"], item: ItemRef, all: string[]): MenuItem[] {
  const index = all.indexOf(item.id);
  return [
    {
      label: "Move up",
      icon: ArrowUp,
      disabled: index <= 0,
      onSelect: () => run({ kind: "place", item, after: all[index - 2] ?? null }),
    },
    {
      label: "Move down",
      icon: ArrowDown,
      disabled: index < 0 || index === all.length - 1,
      onSelect: () => run({ kind: "place", item, after: all[index + 1] ?? null }),
    },
  ];
}
