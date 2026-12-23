import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";

const panel = "scroll-quiet min-h-0 overflow-y-auto rounded-xl border bg-background";

/** The main panel of a view. */
export function Page({ title, actions, bar, children }: { title: string; actions?: ReactNode; /** Stays at the bottom while the page scrolls. */ bar?: ReactNode; children: ReactNode }) {
  return (
    <main className={cn(panel, "@container flex min-w-0 flex-1 flex-col")}>
      <header className="flex items-start justify-between gap-4 px-9 pt-6 pb-5">
        <h1 className="min-w-0 pt-0.5 text-page wrap-anywhere">{title}</h1>
        {actions && <div className="flex shrink-0 gap-2.5">{actions}</div>}
      </header>
      <div className="flex-1 px-9 pb-9">{children}</div>
      {bar}
    </main>
  );
}

type SidePanelProps = {
  title: string;
  /** In place of the title, when the panel has more to show there. */
  header?: ReactNode;
  onClose: () => void;
  className?: string;
  children: ReactNode;
};

/** Shows one item next to the list it came from. Escape closes it. */
export function SidePanel({ title, header, onClose, className, children }: SidePanelProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
  return (
    <aside
      ref={ref}
      tabIndex={-1}
      aria-label={title}
      onKeyDown={(event) => {
        // A field inside uses Escape first, to leave what is being typed.
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }}
      className={cn(panel, "w-101 shrink-0 animate-fade -outline-offset-2", className)}
    >
      <header className="sticky top-0 z-10 flex min-h-15.5 items-center justify-between gap-3 bg-background px-5 py-3">
        {header ?? <h2 className="min-w-0 truncate text-section">{title}</h2>}
        <IconButton icon={X} label="Close panel" keys={["Esc"]} size="sm" onClick={onClose} />
      </header>
      <div className="px-5 pb-5">{children}</div>
    </aside>
  );
}
