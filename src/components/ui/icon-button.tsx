import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { Tooltip } from "./tooltip";

type IconButtonProps = Omit<ComponentProps<typeof Button>, "children" | "aria-label"> & {
  icon: LucideIcon;
  /** Read by screen readers and shown as the tooltip. */
  label: string;
  keys?: string[];
};

/** A button without a visible label. It always has a tooltip and a name. */
export function IconButton({ icon: Icon, label, keys, size, className, variant = "ghost", ...props }: IconButtonProps) {
  return (
    <Tooltip label={label} keys={keys}>
      <Button
        aria-label={label}
        variant={variant}
        size={size}
        className={cn("px-0", size === "sm" ? "w-7" : "w-8.5", className)}
        {...props}
      >
        <Icon className="transition-[scale] duration-150 group-hover/button:scale-110" />
      </Button>
    </Tooltip>
  );
}
