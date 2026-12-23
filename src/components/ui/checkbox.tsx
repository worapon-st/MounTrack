import { motion } from "motion/react";
import { Checkbox as Radix } from "radix-ui";
import { cn } from "@/lib/cn";
import { useTiming } from "@/lib/motion";

type CheckboxProps = {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Only the box, when the text next to it is something else, such as a link. */
  hideLabel?: boolean;
  /** For a setting. A task is struck through when it is done. */
  plain?: boolean;
  tabIndex?: number;
};

/** The empty box uses the text colour: the border token is too faint to find it. */
export function Checkbox({ label, checked, onCheckedChange, hideLabel = false, plain = false, tabIndex }: CheckboxProps) {
  const timing = useTiming("check");
  const box = (
    <Radix.Root
      aria-label={hideLabel ? label : undefined}
      tabIndex={tabIndex}
      checked={checked}
      onCheckedChange={(next) => onCheckedChange(next === true)}
      className="press grid size-4.5 shrink-0 place-items-center rounded-sm border-[1.5px] border-muted-foreground hover:border-foreground data-[state=checked]:border-primary data-[state=checked]:bg-primary"
    >
      <svg viewBox="0 0 12 12" aria-hidden className="size-3 fill-none stroke-primary-foreground stroke-2">
        <motion.path
          d="M2 6.5 4.8 9.2 10 3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={timing}
        />
      </svg>
    </Radix.Root>
  );
  if (hideLabel) return box;
  return (
    <label className="flex min-h-8.5 items-center gap-3 select-none">
      {box}
      <span className={cn("transition-colors duration-200", checked && !plain && "text-muted-foreground line-through")}>
        {label}
      </span>
    </label>
  );
}
