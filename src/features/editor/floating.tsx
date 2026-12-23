import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

export interface Spot {
  left: number;
  top: number;
  bottom: number;
}

type FloatingProps = { spot: Spot; prefer: "above" | "below"; className?: string; children: ReactNode };

/** A panel at a place in the text. It stays inside the window and leaves the focus where it is. */
export function Floating({ spot, prefer, className, children }: FloatingProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const { offsetWidth: width, offsetHeight: height } = panel;
    const above = spot.top - height - 8;
    const below = spot.bottom + 8;
    const fits = prefer === "above" ? above >= 8 : below + height > window.innerHeight - 8 && above >= 8;
    panel.style.left = `${Math.max(8, Math.min(spot.left, window.innerWidth - width - 8))}px`;
    panel.style.top = `${fits ? above : below}px`;
  });
  return createPortal(
    <div
      ref={ref}
      // A click in here does not take the cursor out of the text. A field in here still gets it.
      onMouseDown={(event) => {
        if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
      }}
      className={cn("fixed z-50 animate-fade rounded-lg border bg-popover text-popover-foreground shadow-float", className)}
    >
      {children}
    </div>,
    document.body,
  );
}
