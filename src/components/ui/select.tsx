import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type SelectProps = Omit<ComponentProps<"select">, "aria-label" | "onChange"> & {
  label: string;
  options: readonly { value: string; label: string }[];
  onValueChange: (value: string) => void;
};

/** The system's own menu for one choice out of a few, so typing and arrows work as everywhere. */
export function Select({ label, options, onValueChange, className, ...props }: SelectProps) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <select
        aria-label={label}
        onChange={(event) => onValueChange(event.target.value)}
        className="h-8.5 w-full appearance-none truncate rounded-md border border-input bg-background pr-8 pl-3 transition-colors duration-150 hover:border-muted-foreground"
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
    </span>
  );
}
