import type { ComponentProps, ReactElement, ReactNode } from "react";
import { Popover } from "@/components/ui/popover";
import { cn } from "@/lib/cn";

type ChipProps = Omit<ComponentProps<"button">, "aria-label"> & {
  /** What it is, for screen readers: the value alone does not say. */
  label: string;
  /** Nothing chosen yet, so it is quieter. */
  empty?: boolean;
};

/** A property of a task or project: an icon and its value. */
export function Chip({ label, empty = false, className, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      className={cn(
        "press inline-flex min-h-8.5 max-w-full items-center gap-2 rounded-md border bg-background px-3 py-1 text-left transition-colors duration-150 hover:bg-accent [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
        empty && "text-muted-foreground hover:text-foreground",
        className,
      )}
      {...props}
    >
      <span className="sr-only">{label}: </span>
      {children}
    </button>
  );
}

type ChipPickerProps = ChipProps & {
  /** The choices. Call `close` after one is made. */
  picker: ReactNode | ((close: () => void) => ReactNode);
};

/** A chip that opens its choices. */
export function ChipPicker({ picker, label, ...chip }: ChipPickerProps): ReactElement {
  return (
    <Popover label={label} trigger={<Chip label={label} {...chip} />}>
      {picker}
    </Popover>
  );
}
