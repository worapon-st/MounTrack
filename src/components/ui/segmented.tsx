import { motion } from "motion/react";
import { ToggleGroup } from "radix-ui";
import { useId, type ComponentType } from "react";
import { cn } from "@/lib/cn";
import { useTiming } from "@/lib/motion";

type SegmentedProps<T extends string> = {
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: string; icon?: ComponentType<{ className?: string }> }[];
  /** Shows only the icons where there is little room. */
  shrinks?: boolean;
  /** Only icons, with the words in the tooltip. */
  compact?: boolean;
  className?: string;
};

/** One choice out of a few. The highlight slides to the new one. */
export function Segmented<T extends string>({ label, value, onValueChange, options, shrinks = false, compact = false, className }: SegmentedProps<T>) {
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
      className={cn("inline-flex rounded-lg bg-muted p-0.5", className)}
    >
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <ToggleGroup.Item
          key={option}
          value={option}
          title={compact ? text : undefined}
          // After a click with the mouse the focus would keep keys such as Page Down, which belong to the screen.
          onClick={(event) => event.detail > 0 && event.currentTarget.blur()}
          className={cn(
            "group/segment relative flex h-7.5 min-w-20 items-center justify-center gap-2 rounded-md px-3 font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground data-[state=on]:text-foreground",
            shrinks && "@max-2xl:min-w-10",
            compact && "min-w-9 px-2",
          )}
        >
          {option === value && (
            <motion.span
              layoutId={id}
              // It moves by being drawn in another place. Without this, motion measures the page on every render.
              layoutDependency={id}
              transition={timing}
              className="absolute inset-0 rounded-md border bg-active"
            />
          )}
          {Icon && (
            <Icon className="relative size-4 stroke-[1.75] transition-[scale] duration-150 group-hover/segment:scale-110" />
          )}
          <span className={cn("relative", shrinks && "@max-2xl:sr-only", compact && "sr-only")}>{text}</span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
