import { createContext, use } from "react";
import type { Delta, ItemRef, OpenTabs, Settings, TabTarget, TaskEdit } from "@/api";
import type { Workspace } from "@/features/data/workspace";
import type { Writer } from "@/features/data/writer";

/** What a task key such as S or D asks for. */
export type Property = "status" | "priority" | "start" | "due" | "repeat" | "estimate" | "tags" | "blockedBy" | "blocks" | "list";

/** At most one of these is open, so they cannot stack. */
export type Overlay =
  | { kind: "palette" }
  | { kind: "shortcuts" }
  | { kind: "newSpace"; name: string }
  | { kind: "newFolder"; spaceId: string }
  | { kind: "newList"; spaceId: string; folderId: string | null }
  | { kind: "rename"; item: ItemRef }
  /** With a message, that note becomes the task. */
  | { kind: "newTask"; listId: string | null; edits?: TaskEdit[]; title?: string; message?: string }
  | { kind: "pick"; property: Property; ids: string[] }
  | { kind: "statuses"; owner: ItemRef }
  | { kind: "fields"; owner: ItemRef };

export interface Shell {
  /** All spaces, lists and tasks, with ways to look them up. */
  workspace: Workspace;
  /** Sends a change. A refusal is shown as a message. */
  run: Writer["run"];
  /** The same for a form that shows the refusal itself, or needs the new id. */
  write: (...args: Parameters<Writer["write"]>) => Promise<Delta>;
  /** Waits until every change is saved. */
  settled: () => Promise<void>;
  undo: () => void;
  redo: () => void;
  tabs: OpenTabs;
  changeTabs: (update: (open: OpenTabs) => OpenTabs) => void;
  open: (target: TabTarget) => void;
  favourites: TabTarget[];
  changeFavourites: (update: (favourites: TabTarget[]) => TabTarget[]) => void;
  settings: Settings;
  changeSettings: (patch: Partial<Settings>) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  overlay: Overlay | null;
  setOverlay: (overlay: Overlay | null) => void;
}

export const ShellContext = createContext<Shell | null>(null);

export function useShell(): Shell {
  const shell = use(ShellContext);
  if (!shell) throw new Error("useShell needs the Shell around it.");
  return shell;
}

export function useWorkspace(): Workspace {
  return useShell().workspace;
}
