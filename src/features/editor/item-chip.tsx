import { FilePlus2 } from "lucide-react";
import type { TabTarget } from "@/api";
import { useShell } from "@/features/shell/shell-context";
import { existsIn, labelOf, TargetIcon } from "@/features/tabs/targets";
import { cn } from "@/lib/cn";
import type { LinkTarget } from "@/lib/links";

type ItemChipProps = {
  target: LinkTarget;
  /** The item is gone. This makes a doc with its name. */
  onMissing: (label: string) => void;
};

const chip = "rounded-sm bg-secondary px-1.5 py-0.5 text-left font-medium hover:bg-accent [&_svg]:mr-1.5 [&_svg]:inline [&_svg]:-translate-y-px";

/** A link to a task or a doc inside a text. It shows the name the item has now. */
export function ItemChip({ target: { kind, id, label }, onMissing }: ItemChipProps) {
  const { workspace, open } = useShell();
  const target: TabTarget = { kind, id };
  if (!existsIn(workspace, target)) {
    return (
      <button
        type="button"
        tabIndex={-1}
        title={`“${label}” is not here any more. Click to create a doc with this name.`}
        onClick={() => onMissing(label)}
        className={cn(chip, "text-muted-foreground")}
      >
        <FilePlus2 aria-hidden className="size-4 stroke-[1.75]" />
        <span className="underline decoration-dotted underline-offset-4">{label || "Missing link"}</span>
      </button>
    );
  }
  return (
    <button type="button" tabIndex={-1} onClick={() => open(target)} className={chip}>
      <TargetIcon target={target} workspace={workspace} className="size-4" />
      {labelOf(target, workspace)}
    </button>
  );
}
