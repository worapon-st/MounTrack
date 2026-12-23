import { ArrowLeft, ArrowRight, Keyboard, Moon, PanelLeft, Plus, Search, Sun, X, type LucideIcon } from "lucide-react";
import type { Shell } from "@/features/shell/shell-context";
import { closeTab, stepTab } from "@/features/tabs/tabs";
import { pages } from "@/features/tabs/targets";
import type { Shortcut } from "./shortcut";

export interface AppCommand {
  id: string;
  title: string;
  group: "Create" | "Go to" | "View";
  icon: LucideIcon;
  shortcut?: Shortcut;
  run: () => void;
}

export const findShortcut: Shortcut = { code: "KeyK", label: "K", mod: true };

/** Every action in the app, once. The palette, the keys and the shortcut list read it. */
export function buildCommands(shell: Shell): AppCommand[] {
  const dark = shell.settings.theme === "dark";
  return [
    {
      id: "new-space",
      title: "Create space",
      group: "Create",
      icon: Plus,
      run: () => shell.setOverlay({ kind: "newSpace", name: "" }),
    },
    ...(["today", "projects", "docs", "graph", "chat", "trash", "settings", "components"] as const).map((kind) => ({
      id: `go-${kind}`,
      title: pages[kind].label,
      group: "Go to" as const,
      icon: pages[kind].icon,
      run: () => shell.open({ kind }),
    })),
    {
      id: "find",
      title: "Find",
      group: "View",
      icon: Search,
      shortcut: findShortcut,
      run: () => shell.setOverlay(shell.overlay?.kind === "palette" ? null : { kind: "palette" }),
    },
    {
      id: "next-tab",
      title: "Next tab",
      group: "View",
      icon: ArrowRight,
      shortcut: { code: "Tab", label: "Tab", mod: true },
      run: () => shell.changeTabs((open) => stepTab(open, 1)),
    },
    {
      id: "previous-tab",
      title: "Previous tab",
      group: "View",
      icon: ArrowLeft,
      shortcut: { code: "Tab", label: "Tab", mod: true, shift: true },
      run: () => shell.changeTabs((open) => stepTab(open, -1)),
    },
    {
      id: "close-tab",
      title: "Close tab",
      group: "View",
      icon: X,
      shortcut: { code: "KeyW", label: "W", mod: true },
      run: () => shell.changeTabs((open) => closeTab(open, open.active)),
    },
    {
      id: "theme",
      title: dark ? "Use the light theme" : "Use the dark theme",
      group: "View",
      icon: dark ? Sun : Moon,
      run: () => shell.changeSettings({ theme: dark ? "light" : "dark" }),
    },
    {
      id: "sidebar",
      title: shell.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar",
      group: "View",
      icon: PanelLeft,
      run: shell.toggleSidebar,
    },
    {
      id: "shortcuts",
      title: "Keyboard shortcuts",
      group: "View",
      icon: Keyboard,
      shortcut: { code: "Slash", label: "?", shift: true },
      run: () => shell.setOverlay({ kind: "shortcuts" }),
    },
  ];
}
