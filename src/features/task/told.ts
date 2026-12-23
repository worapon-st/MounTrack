import {
  AlignLeft,
  Calendar,
  Clock,
  FolderInput,
  Gauge,
  Hash,
  ListChecks,
  ListPlus,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SignalHigh,
  SlidersHorizontal,
  SquareCheck,
  Trash2,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import type { FieldValue, Happened, LogAction, TimelineEntry } from "@/api";
import { priorityNames } from "@/features/tasks/names";
import { formatSpent } from "@/features/time/totals";
import { formatPlainDay } from "@/lib/calendar";
import { formatDuration } from "@/lib/duration";
import { describeRule } from "@/lib/recurrence";

type Change = Exclude<Happened, { kind: "comment" }>;

/** One line about a change. A change of status has the ring of the new status in place of an icon. */
export function told(what: Change, today: string): { icon: LucideIcon | null; text: string } {
  switch (what.kind) {
    case "task":
      return { icon: iconOf(what.action, Plus), text: { create: "Created", restore: "Put back from the Trash", delete: "Moved to the Trash", update: "Changed", purge: "Deleted" }[what.action] };
    case "title":
      return { icon: Pencil, text: `Title: “${what.from}” to “${what.to}”` };
    case "description":
      return { icon: AlignLeft, text: "Changed the description" };
    case "status":
      return { icon: null, text: `Status: ${what.from ?? "a deleted status"} to ${what.to ?? "a deleted status"}` };
    case "priority": {
      const name = (value: typeof what.from) => (value === "none" ? null : priorityNames[value]);
      return { icon: SignalHigh, text: moved("Priority", name(what.from), name(what.to)) };
    }
    case "start":
      return { icon: Calendar, text: moved("Start date", day(what.from, today), day(what.to, today)) };
    case "due":
      return { icon: Calendar, text: moved("Due date", day(what.from, today), day(what.to, today)) };
    case "dueTime":
      return { icon: Clock, text: moved("Due time", what.from, what.to) };
    case "estimate": {
      const length = (minutes: number | null) => (minutes === null ? null : formatDuration(minutes));
      return { icon: Gauge, text: moved("Estimate", length(what.from), length(what.to)) };
    }
    case "repeat":
      return { icon: Repeat, text: what.to ? `Repeat: ${describeRule(what.to).replace(/^E/, "e")}` : "Stopped repeating" };
    case "list":
      return { icon: FolderInput, text: `List: ${what.from ?? "a deleted list"} to ${what.to ?? "a deleted list"}` };
    case "tag":
      return { icon: Hash, text: `${what.added ? "Added" : "Removed"} the tag ${what.name === null ? "that was deleted" : `#${what.name}`}` };
    case "blocker":
      return { icon: Waypoints, text: `${what.added ? "Now waits for" : "No longer waits for"} ${what.title === null ? "a deleted task" : `“${what.title}”`}` };
    case "field":
      return { icon: SlidersHorizontal, text: moved(what.name ?? "A deleted field", value(what.from, today), value(what.to, today)) };
    case "subtask":
      return { icon: what.done ? SquareCheck : iconOf(what.action, ListPlus), text: `${what.done ? "Finished" : verbs[what.action]} the subtask “${what.title}”` };
    case "checklistItem":
      if (what.done) return { icon: SquareCheck, text: `Checked off “${what.text}”` };
      return { icon: iconOf(what.action, ListChecks), text: `${verbs[what.action]} “${what.text}” ${{ create: "to", restore: "in" }[what.action as string] ?? "from"} the checklist` };
    case "timerStarted":
      return { icon: Play, text: "Started the timer" };
    case "timerStopped":
      return { icon: Pause, text: `Stopped the timer after ${formatSpent(what.seconds)}` };
    case "time":
      return { icon: iconOf(what.action, Clock), text: `${verbs[what.action]} ${what.action === "update" ? "tracked time to" : "tracked time,"} ${formatSpent(what.seconds)}` };
  }
}

const verbs: Record<LogAction, string> = { create: "Added", update: "Changed", delete: "Deleted", restore: "Put back", purge: "Deleted" };

const iconOf = (action: LogAction, other: LucideIcon) => ({ delete: Trash2, restore: RotateCcw }[action as string] ?? other);

/** Due date: Today, Due date: Today to Tomorrow, or Due date: Today to none. */
const moved = (name: string, from: string | null, to: string | null) => `${name}: ${from === null ? "" : `${from} to `}${to ?? "none"}`;

const day = (key: string | null, today: string) => (key === null ? null : formatPlainDay(key, today));

const number = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 10 });

function value(of: FieldValue | null, today: string): string | null {
  if (of === null) return null;
  if (Array.isArray(of)) return of.join(", ") || null;
  if (typeof of === "number") return number.format(of);
  if (typeof of === "boolean") return of ? "Yes" : "No";
  return /^\d{4}-\d\d-\d\d$/.test(of) ? formatPlainDay(of, today) : of;
}

export interface Shown {
  entries: TimelineEntry[];
  /** How many older changes are left out. */
  left: number;
}

/** Every comment and the newest changes. Writing the description in several goes is one line. */
export function shown(all: readonly TimelineEntry[], most: number): Shown {
  const once = all.filter(({ what, byAi }, i) => !(what.kind === "description" && all[i + 1]?.what.kind === "description" && all[i + 1]?.byAi === byAi));
  const changes = once.filter(({ what }) => what.kind !== "comment");
  const old = new Set(changes.slice(0, Math.max(0, changes.length - most)));
  return { entries: once.filter((entry) => !old.has(entry)), left: old.size };
}
