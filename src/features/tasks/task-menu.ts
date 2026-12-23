import { AppWindow, CalendarDays, CircleDot, CircleSlash2, FolderInput, Hash, PanelRight, Pencil, Repeat, SignalHigh, Timer, Trash2, Waypoints } from "lucide-react";
import type { MenuItem } from "@/components/ui/menu";
import { deleteItems } from "@/features/places/delete-items";
import { favouriteItem } from "@/features/places/place-menu";
import { toggleTimer } from "@/features/time/use-timer";
import type { Property, Shell } from "@/features/shell/shell-context";

type TaskMenu = {
  ids: string[];
  openPanel?: () => void;
  openTab?: () => void;
  /** Changes the title in place. Without it a dialog asks for the new one. */
  rename?: () => void;
};

/** What can be done to one or several tasks. Cards, rows and the task page share it. */
export function taskMenu(shell: Shell, { ids, openPanel, openTab, rename }: TaskMenu): MenuItem[] {
  const [first = ""] = ids;
  const one = ids.length === 1;
  const pick = (property: Property) => () => shell.setOverlay({ kind: "pick", property, ids });
  const items: (MenuItem | false)[] = [
    one && openPanel !== undefined && { label: "Open", icon: PanelRight, keys: ["Enter"], onSelect: openPanel },
    one && openTab !== undefined && { label: "Open in a tab", icon: AppWindow, keys: ["Ctrl", "Enter"], onSelect: openTab },
    one && {
      label: "Rename",
      icon: Pencil,
      keys: ["F2"],
      onSelect: rename ?? (() => shell.setOverlay({ kind: "rename", item: { kind: "task", id: first } })),
    },
    one && favouriteItem(shell, { kind: "task", id: first }),
    one && "separator",
    { label: "Status", icon: CircleDot, keys: ["S"], onSelect: pick("status") },
    { label: "Priority", icon: SignalHigh, keys: ["P"], onSelect: pick("priority") },
    { label: "Due date", icon: CalendarDays, keys: ["D"], onSelect: pick("due") },
    { label: "Repeat", icon: Repeat, keys: ["R"], onSelect: pick("repeat") },
    { label: "Tags", icon: Hash, keys: ["T"], onSelect: pick("tags") },
    { label: "Blocked by", icon: CircleSlash2, keys: ["B"], onSelect: pick("blockedBy") },
    { label: "Blocks", icon: Waypoints, keys: ["Shift", "B"], onSelect: pick("blocks") },
    { label: "Move to another list", icon: FolderInput, keys: ["M"], onSelect: pick("list") },
    one && {
      label: shell.workspace.structure.timer?.taskId === first ? "Stop the timer" : "Start the timer",
      icon: Timer,
      keys: ["W"],
      onSelect: () => toggleTimer(shell, first),
    },
    "separator",
    {
      label: one ? "Move to Trash" : `Move ${ids.length} tasks to Trash`,
      icon: Trash2,
      keys: ["Delete"],
      destructive: true,
      onSelect: () => deleteItems(shell, ids.map((id) => ({ kind: "task", id }))),
    },
  ];
  return items.filter((item) => item !== false);
}
