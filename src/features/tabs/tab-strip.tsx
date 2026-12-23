import { Plus, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import type { OpenTabs } from "@/api";
import { IconButton } from "@/components/ui/icon-button";
import { Highlight } from "@/features/shell/highlight";
import { useShell } from "@/features/shell/shell-context";
import { WindowButtons } from "@/features/shell/window-buttons";
import { findShortcut } from "@/features/shortcuts/commands";
import { keyLabels } from "@/features/shortcuts/shortcut";
import { cn } from "@/lib/cn";
import { closeTab, stepTab, tabKey } from "./tabs";
import { labelOf, TargetIcon } from "./targets";

const keyChanges: Record<string, (open: OpenTabs) => OpenTabs> = {
  ArrowRight: (open) => stepTab(open, 1),
  ArrowLeft: (open) => stepTab(open, -1),
  Delete: (open) => closeTab(open, open.active),
};

/** Tabs share the top edge with the window buttons. Empty space drags the window. */
export function TabStrip() {
  const { tabs: open, changeTabs, workspace, setOverlay } = useShell();
  const list = useRef<HTMLDivElement>(null);
  const focusFollows = useRef(false);

  useEffect(() => {
    const active = list.current?.querySelector<HTMLElement>("[aria-selected=true]");
    active?.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (focusFollows.current) active?.focus();
    focusFollows.current = false;
  }, [open]);

  function changeFromKeyboard(update: (open: OpenTabs) => OpenTabs) {
    focusFollows.current = true;
    changeTabs(update);
  }

  return (
    <div data-tauri-drag-region className="flex h-12.5 shrink-0 items-center gap-1">
      <motion.div
        ref={list}
        layoutScroll
        role="tablist"
        aria-label="Open items"
        className="flex min-w-0 gap-1.25 overflow-x-auto [scrollbar-width:none]"
        onKeyDown={(event) => {
          const change = keyChanges[event.key];
          if (!change || event.ctrlKey || event.metaKey) return;
          event.preventDefault();
          changeFromKeyboard(change);
        }}
      >
        {open.tabs.map((target, index) => {
          const label = labelOf(target, workspace);
          const active = index === open.active;
          const close = () => changeTabs((current) => closeTab(current, index));
          return (
            <div
              key={tabKey(target)}
              role="presentation"
              onAuxClick={(event) => event.button === 1 && close()}
              onMouseDown={(event) => event.button === 1 && event.preventDefault()}
              className={cn(
                "group/tab relative isolate flex h-8.5 w-47.75 min-w-28 shrink items-center rounded-md transition-colors duration-150",
                active ? "font-medium text-foreground" : "bg-foreground/2.5 text-muted-foreground hover:text-foreground",
              )}
            >
              {active && <Highlight group="tabs" />}
              <button
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                title={label}
                onClick={() => changeTabs((current) => ({ ...current, active: index }))}
                className="relative flex h-full min-w-0 flex-1 items-center gap-2 rounded-md pr-8 pl-3 -outline-offset-2 select-none"
              >
                <TargetIcon target={target} workspace={workspace} />
                <span className="truncate">{label}</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={`Close ${label}`}
                onClick={close}
                className="press absolute right-1.5 grid size-5.5 place-items-center rounded-sm text-muted-foreground opacity-0 group-hover/tab:opacity-100 hover:bg-foreground/10 hover:text-foreground"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            </div>
          );
        })}
      </motion.div>
      <IconButton icon={Plus} label="Open something" keys={keyLabels(findShortcut)} onClick={() => setOverlay({ kind: "palette" })} />
      <div data-tauri-drag-region className="min-w-4 flex-1 self-stretch" />
      <WindowButtons />
    </div>
  );
}
