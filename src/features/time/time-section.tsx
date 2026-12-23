import { Ellipsis, Pencil, Plus, Square, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Task, TimeEntry } from "@/api";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { Popover } from "@/components/ui/popover";
import { useShell } from "@/features/shell/shell-context";
import { Section } from "@/features/task/section";
import { dayOf, formatDue } from "@/lib/calendar";
import { formatTime } from "@/lib/date";
import { formatDuration } from "@/lib/duration";
import { useToday } from "@/lib/use-today";
import { TimeForm } from "./time-form";
import { formatClock, formatSpent, secondsOf } from "./totals";
import { stopTimer, useElapsed, useTracked } from "./use-timer";

const FEW = 5;

/** Every stretch of work on a task, against its estimate. */
export function TimeSection({ task, entries, opened }: { task: Task; entries: TimeEntry[]; opened: boolean }) {
  const { seconds } = useTracked(task);
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState(opened);
  const estimate = (task.estimateMinutes ?? 0) * 60;
  const spent = formatSpent(seconds);
  const over = estimate > 0 && seconds > estimate;
  const note = estimate > 0 ? `${spent} of ${formatDuration(estimate / 60)}` : spent;

  return (
    <Section title="Time" note={note}>
      {estimate > 0 && (
        <div className="grid gap-1.5 pt-1 pb-2">
          <div
            role="meter"
            aria-label="Time tracked against the estimate"
            aria-valuemin={0}
            aria-valuemax={estimate / 60}
            aria-valuenow={Math.min(Math.round(seconds / 60), estimate / 60)}
            aria-valuetext={note}
            className="h-1 overflow-hidden rounded-full bg-accent"
          >
            <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.min(100, (seconds / estimate) * 100)}%` }} />
          </div>
          {over && <p className="text-meta text-muted-foreground tabular-nums">{formatSpent(seconds - estimate)} over the estimate</p>}
        </div>
      )}
      <ul aria-label="Time entries">
        {entries.slice(0, all ? undefined : FEW).map((entry) => (
          <EntryRow key={entry.id} entry={entry} />
        ))}
      </ul>
      <div className="flex gap-1 pt-1">
        <Popover
          label="Add time"
          open={adding}
          onOpenChange={setAdding}
          trigger={
            <Button variant="ghost" size="sm">
              <Plus /> Add time
            </Button>
          }
        >
          {(close) => <TimeForm taskId={task.id} onDone={close} />}
        </Popover>
        {entries.length > FEW && (
          <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show all ${entries.length}`}
          </Button>
        )}
      </div>
    </Section>
  );
}

function EntryRow({ entry }: { entry: TimeEntry }) {
  const shell = useShell();
  const today = useToday();
  const [editing, setEditing] = useState(false);
  const elapsed = useElapsed(entry.endedAt ? null : entry);
  const day = formatDue(dayOf(entry.startedAt), today);
  const when = entry.endedAt ? `${formatTime(entry.startedAt)} to ${formatTime(entry.endedAt)}` : `Since ${formatTime(entry.startedAt)}`;
  const name = `${day}, ${when}`;
  return (
    <li className="group/item flex min-h-9 items-center gap-1 rounded-md pr-1 transition-colors duration-150 hover:bg-muted">
      <Popover
        label="Change this time"
        open={editing}
        onOpenChange={setEditing}
        trigger={
          <button
            type="button"
            className="flex min-h-9 min-w-0 flex-1 items-center gap-3 rounded-md px-2.25 text-left tabular-nums -outline-offset-2"
          >
            <span className="w-24 shrink-0 truncate">{day}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{when}</span>
            <span>{entry.endedAt ? formatSpent(secondsOf(entry)) : formatClock(elapsed)}</span>
          </button>
        }
      >
        {(close) => <TimeForm taskId={entry.taskId} entry={entry} onDone={close} />}
      </Popover>
      <Menu
        label={name}
        items={[
          { label: "Change", icon: Pencil, onSelect: () => setEditing(true) },
          ...(entry.endedAt ? [] : [{ label: "Stop the timer", icon: Square, onSelect: () => stopTimer(shell) }]),
          "separator",
          {
            label: "Move to Trash",
            icon: Trash2,
            destructive: true,
            onSelect: () => shell.run({ kind: "delete", items: [{ kind: "timeEntry", id: entry.id }] }),
          },
        ]}
        trigger={
          <IconButton
            icon={Ellipsis}
            size="sm"
            label={`More for ${name}`}
            className="opacity-0 group-focus-within/item:opacity-100 group-hover/item:opacity-100 data-[state=open]:opacity-100"
          />
        }
      />
    </li>
  );
}
