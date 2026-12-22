import { motion } from "motion/react";
import { Checkbox as Radix } from "radix-ui";
import { cn } from "@/lib/cn";
import { useTiming } from "@/lib/motion";

type CheckboxProps = {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

/** The empty box uses the text colour: the border token is too faint to find it. */
export function Checkbox({ label, checked, onCheckedChange }: CheckboxProps) {
  const timing = useTiming("check");
  return (
    <label className="flex min-h-8.5 items-center gap-3 select-none">
      <Radix.Root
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
      <span className={cn("transition-colors duration-200", checked && "text-muted-foreground line-through")}>
        {label}
      </span>
    </label>
  );
}
