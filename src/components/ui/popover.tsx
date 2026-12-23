import { Popover as Radix } from "radix-ui";
import { useState, type ReactElement, type ReactNode } from "react";

type PopoverProps = {
  /** One element that takes a ref, such as a Button. */
  trigger: ReactElement;
  /** Names the panel for screen readers. */
  label: string;
  align?: "start" | "center" | "end";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode | ((close: () => void) => ReactNode);
};

/** A small panel next to what opened it. Escape and a click outside close it, and focus goes back. */
export function Popover({ trigger, label, align = "start", open, onOpenChange, children }: PopoverProps) {
  const [openedHere, setOpenedHere] = useState(false);
  const change = (next: boolean) => {
    setOpenedHere(next);
    onOpenChange?.(next);
  };
  return (
    <Radix.Root open={open ?? openedHere} onOpenChange={change}>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          aria-label={label}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          // An open panel keeps its keys, so none of them reaches the view behind it.
          onKeyDown={(event) => event.stopPropagation()}
          className="scroll-quiet z-50 max-h-(--radix-popover-content-available-height) max-w-[calc(100vw-1rem)] animate-pop overflow-y-auto rounded-lg border bg-popover text-popover-foreground shadow-float outline-none"
        >
          {typeof children === "function" ? children(() => change(false)) : children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
