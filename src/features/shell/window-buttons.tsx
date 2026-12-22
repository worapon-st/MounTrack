import { Minus, Square, X, type LucideIcon } from "lucide-react";
import { api } from "@/api";
import { cn } from "@/lib/cn";

/** The window has no system title bar, so every state of the app must show these. */
export function WindowButtons() {
  return (
    <div className="flex shrink-0 self-start">
      <WindowButton icon={Minus} label="Minimise" onClick={api.window.minimize} />
      <WindowButton icon={Square} label="Maximise or restore" onClick={api.window.toggleMaximize} />
      <WindowButton icon={X} label="Close Workbench" onClick={api.window.close} closes />
    </div>
  );
}

type WindowButtonProps = { icon: LucideIcon; label: string; closes?: boolean; onClick: () => Promise<void> };

/** Reaches the edge of the window, so throwing the pointer into the corner closes it. */
function WindowButton({ icon: Icon, label, closes = false, onClick }: WindowButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => void onClick()}
      className={cn(
        "grid h-9 w-11.5 shrink-0 place-items-center self-start text-muted-foreground transition-colors duration-150 -outline-offset-2",
        closes ? "hover:bg-destructive hover:text-background" : "hover:bg-foreground/8 hover:text-foreground",
      )}
    >
      <Icon aria-hidden className={cn("stroke-[1.75]", Icon === Square ? "size-3" : "size-4")} />
    </button>
  );
}
