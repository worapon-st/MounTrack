import { createContext, use } from "react";
import type { OpenTabs, Settings, Space, TabTarget } from "@/api";

/** At most one of these is open, so they cannot stack. */
export type Overlay = { kind: "palette" } | { kind: "shortcuts" } | { kind: "newSpace"; name: string } | null;

export interface Shell {
  tabs: OpenTabs;
  changeTabs: (update: (open: OpenTabs) => OpenTabs) => void;
  open: (target: TabTarget) => void;
  spaces: Space[];
  settings: Settings;
  changeSettings: (patch: Partial<Settings>) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  overlay: Overlay;
  setOverlay: (overlay: Overlay) => void;
}

export const ShellContext = createContext<Shell | null>(null);

export function useShell(): Shell {
  const shell = use(ShellContext);
  if (!shell) throw new Error("useShell needs the Shell around it.");
  return shell;
}
