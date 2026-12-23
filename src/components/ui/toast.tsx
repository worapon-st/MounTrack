import { CircleAlert, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "./button";
import { IconButton } from "./icon-button";

type ToastOptions = {
  message: string;
  action?: { label: string; onSelect: () => void };
  /** An error stays until it is dismissed. */
  tone?: "error";
};
type Shown = ToastOptions & { id: number };

const SECONDS = 6;
let shown: Shown | null = null;
let made = 0;
const listeners = new Set<() => void>();

function show(next: Shown | null) {
  shown = next;
  listeners.forEach((notify) => notify());
}
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};
const dismiss = (id: number) => shown?.id === id && show(null);

/** Says what just happened, with one way to act on it. A new message replaces the one before. */
export function toast(options: ToastOptions) {
  made += 1;
  show({ ...options, id: made });
}

/** Shows the messages. The window has one of these. */
export function Toaster() {
  const current = useSyncExternalStore(subscribe, () => shown);
  const failed = current?.tone === "error";
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-6 z-50 [body:has([data-agent-bar])_&]:bottom-23 flex justify-center">
      {/* Always there, because screen readers only announce changes inside a region they know. */}
      <div role="status" aria-live="polite">
        {current && !failed && <Message key={current.id} {...current} />}
      </div>
      {current && failed && (
        <div role="alert">
          <Message key={current.id} {...current} />
        </div>
      )}
    </div>
  );
}

function Message({ id, message, action, tone }: Shown) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const stays = tone === "error" || hovered || focused;
  useEffect(() => {
    if (stays) return;
    const timer = setTimeout(() => dismiss(id), SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [id, stays]);

  return (
    <div
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="pointer-events-auto flex min-h-11.5 max-w-130 animate-pop items-center gap-3 rounded-lg border bg-popover py-2 pr-2 pl-4 text-popover-foreground shadow-float"
    >
      {tone === "error" && <CircleAlert aria-hidden className="size-4 shrink-0 stroke-[1.75] text-destructive" />}
      <p className="min-w-0 flex-1 wrap-anywhere">{message}</p>
      {action && (
        <Button
          size="sm"
          onClick={() => {
            dismiss(id);
            action.onSelect();
          }}
        >
          {action.label}
        </Button>
      )}
      <IconButton icon={X} label="Dismiss" size="sm" onClick={() => dismiss(id)} />
    </div>
  );
}
