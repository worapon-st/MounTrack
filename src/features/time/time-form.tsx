import { useId, useState } from "react";
import type { AppError, TimeEntry } from "@/api";
import { Button } from "@/components/ui/button";
import { useShell } from "@/features/shell/shell-context";
import { dayOf, formatDue, parsePastDay, parseTime, startOf } from "@/lib/calendar";
import { formatTime } from "@/lib/date";
import { formatDuration, parseDuration } from "@/lib/duration";
import { useToday } from "@/lib/use-today";
import { secondsOf } from "./totals";

type TimeFormProps = { taskId: string; entry?: TimeEntry; onDone: () => void };

const field =
  "h-8.5 w-full min-w-0 rounded-md border border-input bg-background px-3 tabular-nums transition-colors duration-150 placeholder:text-muted-foreground hover:border-muted-foreground aria-invalid:border-destructive";

/** Adds time that was not tracked, or corrects an entry. The timer that runs only has a start. */
export function TimeForm({ taskId, entry, onDone }: TimeFormProps) {
  const { write } = useShell();
  const today = useToday();
  const [openedAt] = useState(() => Date.now());
  const runs = entry !== undefined && entry.endedAt === null;
  const seconds = entry && !runs ? secondsOf(entry) : 0;
  const saved = {
    length: seconds > 0 ? formatDuration(Math.max(1, Math.round(seconds / 60))) : "",
    day: entry ? formatDue(dayOf(entry.startedAt), today) : "Today",
    start: entry ? formatTime(entry.startedAt) : "",
  };
  const [length, setLength] = useState(saved.length);
  const [dayText, setDayText] = useState(saved.day);
  const [start, setStart] = useState(saved.start);
  const [error, setError] = useState<string>();
  const id = useId();

  const minutes = parseDuration(length);
  // What was not touched keeps its seconds, and a day such as “Sun 20 Dec” its year.
  const day = entry && dayText === saved.day ? dayOf(entry.startedAt) : parsePastDay(dayText, today);
  const duration = entry && length === saved.length ? seconds * 1000 : (minutes ?? 0) * 60_000;
  const time = parseTime(start);

  /** Without a start it ended just now, or began at nine on an earlier day. */
  function startsAt(): number | null {
    if (!day) return null;
    if (entry && dayText === saved.day && start === saved.start) return new Date(entry.startedAt).getTime();
    if (start.trim() === "") return day === today ? Math.max(openedAt - duration, startOf(day).getTime()) : at(day, "09:00");
    return time ? at(day, time) : null;
  }
  const from = startsAt();
  const wrong = !day
    ? "That is not a day. Try yesterday, fri or 20 dec."
    : from === null
      ? "That is not a time. Try 9:30 or 17:00."
      : !runs && duration === 0
        ? "Write how long it took, such as 45m or 1h 30m."
        : null;
  const span = from !== null && !wrong && !runs ? `${formatTime(from)} to ${formatTime(from + duration)}` : null;

  async function save() {
    if (wrong || from === null) {
      setError(wrong ?? undefined);
      return;
    }
    const startedAt = new Date(from).toISOString();
    const endedAt = new Date(from + duration).toISOString();
    try {
      if (entry) await write({ kind: "editTime", id: entry.id, startedAt, endedAt: runs ? null : endedAt });
      else await write({ kind: "addTime", taskId, startedAt, endedAt });
      onDone();
    } catch (reason) {
      setError((reason as AppError).message);
    }
  }

  const input = (label: string, value: string, change: (text: string) => void, placeholder: string, autoFocus = false) => (
    <label className="grid min-w-0 gap-1">
      <span className="text-meta text-muted-foreground">{label}</span>
      <input
        autoFocus={autoFocus}
        autoComplete="off"
        aria-describedby={id}
        placeholder={placeholder}
        value={value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          change(event.target.value);
          setError(undefined);
        }}
        className={field}
      />
    </label>
  );

  return (
    <form
      noValidate
      className="grid w-80 max-w-full gap-3 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className={runs ? "grid grid-cols-2 gap-2" : "grid grid-cols-[1.1fr_1.2fr_0.9fr] gap-2"}>
        {!runs && input("How long", length, setLength, "1h 30m", true)}
        {input("Day", dayText, setDayText, "Today")}
        {input(runs ? "Started at" : "From", start, setStart, from !== null && duration > 0 ? formatTime(from) : "09:00", runs)}
      </div>
      <p
        id={id}
        role={error ? "alert" : undefined}
        className={error ? "text-meta text-destructive" : "min-h-4.5 text-meta text-muted-foreground tabular-nums"}
      >
        {error ?? (span && day ? `${formatDue(day, today)}, ${span}` : "")}
      </p>
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary">
          {entry ? "Save" : "Add time"}
        </Button>
      </div>
    </form>
  );
}

function at(day: string, time: string): number {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return startOf(day).setHours(hour, minute);
}
