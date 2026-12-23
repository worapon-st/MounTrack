import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Page text that can be edited in place. It grows with what is written. */
export function TextArea({ label, className, ...props }: Omit<ComponentProps<"textarea">, "aria-label"> & { label: string }) {
  return (
    <textarea
      aria-label={label}
      rows={1}
      className={cn(
        "-mx-2 -my-1 field-sizing-content w-[calc(100%+1rem)] resize-none rounded-md bg-transparent px-2 py-1 text-body wrap-anywhere transition-colors duration-150 -outline-offset-1 placeholder:text-muted-foreground hover:bg-muted focus:bg-transparent",
        className,
      )}
      {...props}
    />
  );
}
