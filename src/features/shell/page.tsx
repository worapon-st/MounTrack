import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";

const panel = "scroll-quiet min-h-0 overflow-y-auto rounded-xl border bg-background";

/** The main panel of a view. */
export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className={cn(panel, "@container flex min-w-0 flex-1 flex-col")}>
      <header className="flex items-start justify-between gap-4 px-9 pt-6 pb-5">
        <h1 className="min-w-0 pt-0.5 text-page wrap-anywhere">{title}</h1>
        {actions && <div className="flex shrink-0 gap-2.5">{actions}</div>}
      </header>
      <div className="flex-1 px-9 pb-9">{children}</div>
    </main>
  );
}

/** Shows one item next to the list it came from. Escape closes it. */
export function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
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
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className={cn(panel, "w-101 shrink-0 animate-fade -outline-offset-2")}
    >
      <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
        <h2 className="min-w-0 truncate text-section">{title}</h2>
        <IconButton icon={X} label="Close panel" keys={["Esc"]} size="sm" onClick={onClose} />
      </header>
      <div className="px-5 pb-5">{children}</div>
    </aside>
  );
}
