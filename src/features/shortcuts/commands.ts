import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  ArrowUpToLine,
  AppWindow,
  Bot,
  Calendar,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  CircleSlash2,
  Eraser,
  FilePlus2,
  Filter,
  FolderInput,
  Hash,
  Keyboard,
  Layers,
  ListChecks,
  ListPlus,
  MessageSquarePlus,
  Moon,
  PanelLeft,
  PanelRight,
  Pencil,
  PencilLine,
  Plus,
  Redo2,
  Repeat,
  Search,
  SignalHigh,
  SquareCheck,
  Timer,
  Sun,
  Trash2,
  Undo2,
  Waypoints,
  X,
  type LucideIcon,
} from "lucide-react";
import { openAgent } from "@/features/agent/panel-store";
import { goToCapture } from "@/features/capture/today-capture";
import { newDoc } from "@/features/docs/doc-menu";
import { deleteItems } from "@/features/places/delete-items";
import { projectViews } from "@/features/project/views";
import type { Property, Shell } from "@/features/shell/shell-context";
import { activeTarget, closeTab, stepTab } from "@/features/tabs/tabs";
import { pages } from "@/features/tabs/targets";
import { stopTimer, toggleTimer } from "@/features/time/use-timer";
import type { Shortcut } from "./shortcut";
import { viewKeys, type ViewKeys } from "./view-keys";

export const commandGroups = ["Task", "Create", "View", "Go to"] as const;

export interface AppCommand {
  id: string;
  title: string;
  group: (typeof commandGroups)[number];
  icon: LucideIcon;
  /** The first one is shown next to the title. */
  shortcuts?: Shortcut[];
  /** Moving around with the keys. It means nothing in the palette. */
  keysOnly?: boolean;
  /** Whether it can do anything now. Asked when the palette opens. */
  available?: () => boolean;
  run: () => void;
}

const key = (code: string, label = code.replace(/^(Key|Digit)/, ""), held: Partial<Shortcut> = {}): Shortcut => ({ code, label, ...held });
const mod = { mod: true } as const;
const shift = { shift: true } as const;

export const findShortcut = key("KeyK", "K", { mod: true, whileTyping: true });

/** Every action in the app, once. The palette, the keys and the shortcut list read it. */
export function buildCommands(shell: Shell): AppCommand[] {
  return [...taskCommands(shell), ...createCommands(shell), ...viewCommands(shell), ...pageCommands(shell)];
}

function taskCommands(shell: Shell): AppCommand[] {
  const targets = () => viewKeys().targets?.() ?? [];
  const available = () => targets().length > 0;
  const task = (id: string, title: string, icon: LucideIcon, shortcuts: Shortcut[], act: (ids: string[]) => void): AppCommand => ({
    id,
    title,
    group: "Task",
    icon,
    shortcuts,
    available,
    run: () => {
      const ids = targets();
      if (ids.length > 0) act(ids);
    },
  });
  const pick = (property: Property, title: string, icon: LucideIcon, code: string, held?: Partial<Shortcut>) =>
    task(property, title, icon, [key(code, undefined, held)], (ids) => shell.setOverlay({ kind: "pick", property, ids }));
  const move = (id: string, title: string, icon: LucideIcon, act: (keys: ViewKeys) => void, ...shortcuts: Shortcut[]): AppCommand => ({
    id,
    title,
    group: "Task",
    icon,
    shortcuts,
    keysOnly: true,
    run: () => act(viewKeys()),
  });

  return [
    pick("status", "Set status", CircleDot, "KeyS"),
    pick("priority", "Set priority", SignalHigh, "KeyP"),
    pick("due", "Set due date", Calendar, "KeyD"),
    pick("repeat", "Repeat", Repeat, "KeyR"),
    pick("tags", "Set tags", Hash, "KeyT"),
    pick("blockedBy", "Set what it is blocked by", CircleSlash2, "KeyB"),
    pick("blocks", "Set what it blocks", Waypoints, "KeyB", shift),
    pick("list", "Move to another list", FolderInput, "KeyM"),
    {
      ...task("timer", "Start or stop the timer", Timer, [key("KeyW")], () => undefined),
      available: () => targets().length > 0 || shell.workspace.structure.timer !== null,
      run: () => {
        const [id] = targets();
        if (id) toggleTimer(shell, id);
        else stopTimer(shell);
      },
    },
    task("rename", "Rename task", Pencil, [key("F2")], ([id = ""]) => {
      const { rename } = viewKeys();
      if (rename) rename();
      else shell.setOverlay({ kind: "rename", item: { kind: "task", id } });
    }),
    { ...task("comment", "Write a comment", MessageSquarePlus, [key("KeyC", undefined, shift)], () => undefined), available: () => viewKeys().comment !== undefined, run: () => viewKeys().comment?.() },
    task("open", "Open beside the list", PanelRight, [key("Enter")], () => viewKeys().open?.(false)),
    task("open-tab", "Open in a tab", AppWindow, [key("Enter", "Enter", mod)], () => viewKeys().open?.(true)),
    task("select", "Select or unselect", SquareCheck, [key("KeyX")], () => viewKeys().toggle?.()),
    task("delete", "Move to Trash", Trash2, [key("Delete")], (ids) => deleteItems(shell, ids.map((id) => ({ kind: "task", id })))),
    move("next", "Next task", ArrowDown, (keys) => keys.step?.(1, false), key("KeyJ"), key("ArrowDown", "↓")),
    move("previous", "Previous task", ArrowUp, (keys) => keys.step?.(-1, false), key("KeyK"), key("ArrowUp", "↑")),
    move("right", "Next column", ArrowRight, (keys) => keys.side?.(1), key("ArrowRight", "→")),
    move("left", "Previous column", ArrowLeft, (keys) => keys.side?.(-1), key("ArrowLeft", "←")),
    move("extend-down", "Select the next task too", ListChecks, (keys) => keys.step?.(1, true), key("ArrowDown", "↓", shift), key("KeyJ", "J", shift)),
    move("extend-up", "Select the previous task too", ListChecks, (keys) => keys.step?.(-1, true), key("ArrowUp", "↑", shift), key("KeyK", "K", shift)),
    move("select-all", "Select all tasks", ListChecks, (keys) => keys.selectAll?.(), key("KeyA", "A", mod)),
    move("move-down", "Move the task down", ArrowDownToLine, (keys) => keys.move?.("down"), key("ArrowDown", "↓", mod)),
    move("move-up", "Move the task up", ArrowUpToLine, (keys) => keys.move?.("up"), key("ArrowUp", "↑", mod)),
    move("move-right", "Move the task to the next column", ArrowRightToLine, (keys) => keys.move?.("right"), key("ArrowRight", "→", mod)),
    move("move-left", "Move the task to the previous column", ArrowLeftToLine, (keys) => keys.move?.("left"), key("ArrowLeft", "←", mod)),
    move("longer", "End a day later", ArrowRightToLine, (keys) => keys.stretch?.(1), key("ArrowRight", "→", { ...mod, ...shift })),
    move("shorter", "End a day earlier", ArrowLeftToLine, (keys) => keys.stretch?.(-1), key("ArrowLeft", "←", { ...mod, ...shift })),
    move("clear", "Close the panel or clear the selection", Eraser, (keys) => keys.clear?.(), key("Escape", "Esc")),
  ];
}

function createCommands(shell: Shell): AppCommand[] {
  const place = (): { spaceId: string; folderId: string | null } | null => {
    const target = activeTarget(shell.tabs);
    const { list, folder, space } = shell.workspace;
    if (target.kind === "space" && space.has(target.id)) return { spaceId: target.id, folderId: null };
    const inFolder = target.kind === "folder" ? folder.get(target.id) : undefined;
    if (inFolder) return { spaceId: inFolder.spaceId, folderId: inFolder.id };
    const inList = target.kind === "list" ? list.get(target.id) : undefined;
    return inList ? { spaceId: inList.spaceId, folderId: inList.folderId } : null;
  };
  const create = { group: "Create", icon: Plus } as const;
  return [
    { ...create, id: "capture", title: "Write a note or a task", icon: PencilLine, shortcuts: [key("KeyN")], run: () => goToCapture(shell) },
    { ...create, id: "agent", title: "Ask the agent", icon: Bot, shortcuts: [key("KeyJ", "J", { mod: true, whileTyping: true })], run: () => openAgent() },
    {
      ...create,
      id: "new-task",
      title: "Create task",
      icon: ListPlus,
      shortcuts: [key("KeyC")],
      run: () => shell.setOverlay({ kind: "newTask", listId: viewKeys().newTaskList?.() ?? null }),
    },
    {
      ...create,
      id: "new-list",
      title: "Create list",
      available: () => place() !== null,
      run: () => {
        const at = place();
        if (at) shell.setOverlay({ kind: "newList", ...at });
      },
    },
    {
      ...create,
      id: "new-folder",
      title: "Create folder",
      available: () => place() !== null,
      run: () => {
        const at = place();
        if (at) shell.setOverlay({ kind: "newFolder", spaceId: at.spaceId });
      },
    },
    { ...create, id: "new-doc", title: "Create doc", icon: FilePlus2, run: () => newDoc(shell, null) },
    { ...create, id: "new-space", title: "Create space", icon: Layers, run: () => shell.setOverlay({ kind: "newSpace", name: "" }) },
  ];
}

function viewCommands(shell: Shell): AppCommand[] {
  const dark = shell.settings.theme === "dark";
  const view = (id: string, title: string, icon: LucideIcon, run: () => void, ...shortcuts: Shortcut[]): AppCommand => ({
    id,
    title,
    group: "View",
    icon,
    shortcuts,
    run,
  });
  return [
    view(
      "find",
      "Find",
      Search,
      () => shell.setOverlay(shell.overlay?.kind === "palette" ? null : { kind: "palette" }),
      findShortcut,
    ),
    view("undo", "Undo the last change", Undo2, shell.undo, key("KeyZ", "Z", mod)),
    view("redo", "Redo", Redo2, shell.redo, key("KeyZ", "Z", { ...mod, ...shift }), key("KeyY", "Y", mod)),
    ...projectViews.map(({ value, label, icon }, index) => ({
      ...view(`show-${value}`, `Show as ${label.toLowerCase()}`, icon, () => viewKeys().show?.(value), key(`Digit${index + 1}`)),
      available: () => viewKeys().show !== undefined,
    })),
    {
      ...view("filter", "Filter tasks", Filter, () => viewKeys().filter?.(), key("KeyF")),
      available: () => viewKeys().filter !== undefined,
    },
    {
      ...view("earlier", "Show earlier days", ChevronLeft, () => viewKeys().page?.(-1), key("PageUp", "PgUp")),
      available: () => viewKeys().page !== undefined,
    },
    {
      ...view("later", "Show later days", ChevronRight, () => viewKeys().page?.(1), key("PageDown", "PgDn")),
      available: () => viewKeys().page !== undefined,
    },
    {
      ...view("now", "Show today", CalendarCheck, () => viewKeys().now?.(), key("Home")),
      available: () => viewKeys().now !== undefined,
    },
    view("next-tab", "Next tab", ArrowRight, () => shell.changeTabs((open) => stepTab(open, 1)), key("Tab", "Tab", { mod: true, whileTyping: true })),
    view(
      "previous-tab",
      "Previous tab",
      ArrowLeft,
      () => shell.changeTabs((open) => stepTab(open, -1)),
      key("Tab", "Tab", { mod: true, shift: true, whileTyping: true }),
    ),
    view(
      "close-tab",
      "Close tab",
      X,
      () => shell.changeTabs((open) => closeTab(open, open.active)),
      key("KeyW", "W", { mod: true, whileTyping: true }),
    ),
    view("theme", dark ? "Use the light theme" : "Use the dark theme", dark ? Sun : Moon, () =>
      shell.changeSettings({ theme: dark ? "light" : "dark" }),
    ),
    view("sidebar", shell.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar", PanelLeft, shell.toggleSidebar),
    view("shortcuts", "Keyboard shortcuts", Keyboard, () => shell.setOverlay({ kind: "shortcuts" }), key("Slash", "?", shift)),
  ];
}

function pageCommands(shell: Shell): AppCommand[] {
  return (["today", "projects", "docs", "graph", "chat", "time", "trash", "settings", "components"] as const).map((kind) => ({
    id: `go-${kind}`,
    title: pages[kind].label,
    group: "Go to",
    icon: pages[kind].icon,
    run: () => shell.open({ kind }),
  }));
}
