import { Dialog as Radix } from "radix-ui";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type DialogProps = {
  title: string;
  /** Hides the title visually when the content already says it. */
  hideTitle?: boolean;
  onClose: () => void;
  className?: string;
  children: ReactNode;
};

let opener: Element | null = null;

/** One dialog can lead to another, so only an element outside them counts. */
function rememberOpener() {
  const focused = document.activeElement;
  if (!focused?.closest("[role=dialog]")) opener = focused;
}

/** Mount it to open it. Escape and a click outside close it, and focus goes back. */
export function Dialog({ title, hideTitle = false, onClose, className, children }: DialogProps) {
  useState(rememberOpener);
  return (
    <Radix.Root open onOpenChange={(open) => !open && onClose()}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 animate-fade bg-sidebar/60" />
        <Radix.Content
          aria-describedby={undefined}
          // A field that is being changed uses Escape to take that back.
          onEscapeKeyDown={(event) => {
            if (event.target instanceof Element && event.target.closest("[data-uses-escape]")) event.preventDefault();
          }}
          onCloseAutoFocus={() => {
            // When this one led to another, that one has the focus by now.
            if (opener instanceof HTMLElement && !document.querySelector("[role=dialog]")) opener.focus();
          }}
          className={cn(
            "fixed top-[18vh] left-1/2 z-50 w-[min(27.5rem,calc(100vw-2rem))] -translate-x-1/2 animate-pop rounded-xl border bg-popover text-popover-foreground shadow-float outline-none",
            className,
          )}
        >
          <Radix.Title className={hideTitle ? "sr-only" : "px-5 pt-4.5 text-section"}>{title}</Radix.Title>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
