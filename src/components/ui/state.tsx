import type { LucideIcon } from "lucide-react";
import { RotateCw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "./button";

type EmptyStateProps = { icon: LucideIcon; title: string; children: ReactNode; action?: ReactNode };

/** Says what belongs here and how to begin. */
export function EmptyState({ icon: Icon, title, children, action }: EmptyStateProps) {
  return (
    <div className="grid max-w-100 justify-items-start gap-1.5">
      <Icon aria-hidden className="mb-2 size-5 stroke-[1.75] text-muted-foreground" />
      <h2 className="text-section">{title}</h2>
      <p className="text-muted-foreground">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** Says what went wrong in the app's own words, with a way to try again. */
export function ErrorState({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="grid max-w-120 justify-items-start gap-1.5">
      <h2 className="text-section">{title}</h2>
      <p className="wrap-anywhere text-muted-foreground">{message}</p>
      {onRetry && (
        <Button className="mt-3" onClick={onRetry}>
          <RotateCw /> Try again
        </Button>
      )}
    </div>
  );
}

/** Stays silent for 300ms, so quick loads never flash a message. */
export function Loading({ label }: { label: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 300);
    return () => clearTimeout(timer);
  }, []);
  return (
    <p role="status" className="text-muted-foreground">
      {visible && label}
    </p>
  );
}
