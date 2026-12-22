import type { LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { ToggleGroup } from "radix-ui";
import { useId } from "react";
import { useTiming } from "@/lib/motion";

type SegmentedProps<T extends string> = {
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: string; icon?: LucideIcon }[];
};

/** One choice out of a few. The highlight slides to the new one. */
export function Segmented<T extends string>({ label, value, onValueChange, options }: SegmentedProps<T>) {
  const id = useId();
  const timing = useTiming("highlight");
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        const chosen = options.find((option) => option.value === next);
        if (chosen) onValueChange(chosen.value);
      }}
      className="inline-flex rounded-lg bg-muted p-0.5"
    >
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <ToggleGroup.Item
          key={option}
          value={option}
          className="group/segment relative flex h-7.5 min-w-20 items-center justify-center gap-2 rounded-md px-3 font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground data-[state=on]:text-foreground"
        >
          {option === value && (
            <motion.span
              layoutId={id}
              transition={timing}
              className="absolute inset-0 rounded-md border bg-background"
            />
          )}
          {Icon && (
            <Icon className="relative size-4 stroke-[1.75] transition-[scale] duration-150 group-hover/segment:scale-110" />
          )}
          <span className="relative">{text}</span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
