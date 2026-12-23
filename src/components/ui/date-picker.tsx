import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  addDays,
  addMonths,
  formatDue,
  formatFullDay,
  formatMonth,
  monthGrid,
  parseDay,
  parseTime,
  todayKey,
  weekdayOf,
} from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { IconButton } from "./icon-button";

type DatePickerProps = {
  /** `YYYY-MM-DD`, or null for no date. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** What the date is for, such as "Due date". */
  label: string;
  /** `HH:MM`. The field shows only with `onTimeChange`, and works once there is a date. */
  time?: string | null;
  onTimeChange?: (time: string | null) => void;
};

const field =
  "h-8.5 w-full rounded-md border border-input bg-background px-3 transition-colors duration-150 placeholder:text-muted-foreground hover:border-muted-foreground aria-invalid:border-destructive disabled:opacity-50";

/** Type a day, choose a quick one, or walk the month with the arrow keys. */
export function DatePicker({ value, onChange, label, time = null, onTimeChange }: DatePickerProps) {
  const today = todayKey();
  const [cursor, setCursor] = useState(value ?? today);
  const choose = (day: string | null) => {
    if (day) setCursor(day);
    onChange(day);
  };
  const quick = [
    ["Today", today],
    ["Tomorrow", addDays(today, 1)],
    ["Next week", addDays(today, 7 - weekdayOf(today))],
    ["No date", null],
  ] as const;

  return (
    <div role="group" aria-label={label} className="grid w-80 max-w-full gap-2.5 p-3">
      <DayField label={label} today={today} onChoose={choose} />
      <div className="flex justify-between">
        {quick.map(([name, day]) => (
          <Button key={name} size="sm" className="px-2" onClick={() => choose(day)}>
            {name}
          </Button>
        ))}
      </div>
      <Month cursor={cursor} today={today} selected={value} onMove={setCursor} onChoose={choose} />
      {onTimeChange && <TimeField key={time} time={time} disabled={value === null} onChange={onTimeChange} />}
    </div>
  );
}

function DayField({ label, today, onChoose }: { label: string; today: string; onChoose: (day: string) => void }) {
  const [text, setText] = useState("");
  const [refused, setRefused] = useState(false);
  const errorId = useId();
  const day = parseDay(text, today);
  return (
    <div className="grid gap-1.5">
      <div className="relative">
        <input
          autoFocus
          aria-label={`${label}, typed`}
          aria-invalid={refused || undefined}
          aria-describedby={refused ? errorId : undefined}
          autoComplete="off"
          placeholder="tomorrow, fri or 25 dec"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setRefused(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (day) {
              setText("");
              onChoose(day);
            } else setRefused(text.trim() !== "");
          }}
          className={cn(field, day && "pr-32")}
        />
        {day && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-meta text-muted-foreground">
            {formatDue(day, today)}
          </span>
        )}
      </div>
      {refused && (
        <p id={errorId} role="alert" className="text-meta text-destructive">
          That is not a day. Try fri, +3 or 25 dec.
        </p>
      )}
    </div>
  );
}

const headers = [
  ["Mo", "Monday"],
  ["Tu", "Tuesday"],
  ["We", "Wednesday"],
  ["Th", "Thursday"],
  ["Fr", "Friday"],
  ["Sa", "Saturday"],
  ["Su", "Sunday"],
] as const;

type MonthProps = {
  /** The day the arrow keys are on. Its month shows. */
  cursor: string;
  today: string;
  selected: string | null;
  onMove: (day: string) => void;
  onChoose: (day: string) => void;
};

function Month({ cursor, today, selected, onMove, onChoose }: MonthProps) {
  const grid = useRef<HTMLDivElement>(null);
  const focusFollows = useRef(false);
  const title = formatMonth(cursor);

  useEffect(() => {
    if (focusFollows.current) grid.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
    focusFollows.current = false;
  }, [cursor]);

  function onKeyDown(event: KeyboardEvent) {
    const week = weekdayOf(cursor);
    const next = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -week),
      End: () => addDays(cursor, 6 - week),
      PageUp: () => addMonths(cursor, -1),
      PageDown: () => addMonths(cursor, 1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    focusFollows.current = true;
    onMove(next());
  }

  return (
    <div>
      <div className="flex items-center gap-1 pb-1">
        <p aria-live="polite" className="flex-1 pl-2 font-medium">
          {title}
        </p>
        <IconButton icon={ChevronLeft} label="Previous month" size="sm" onClick={() => onMove(addMonths(cursor, -1))} />
        <IconButton icon={ChevronRight} label="Next month" size="sm" onClick={() => onMove(addMonths(cursor, 1))} />
      </div>
      <div ref={grid} role="grid" aria-label={title} onKeyDown={onKeyDown}>
        <div role="row" className="grid grid-cols-7">
          {headers.map(([short, name]) => (
            <span key={name} role="columnheader" aria-label={name} className="grid h-7 place-items-center text-meta text-muted-foreground">
              {short}
            </span>
          ))}
        </div>
        {monthGrid(cursor).map((week) => (
          <div key={week[0]} role="row" className="grid grid-cols-7">
            {week.map((day) => (
              <button
                key={day}
                type="button"
                role="gridcell"
                tabIndex={day === cursor ? 0 : -1}
                aria-label={formatFullDay(day)}
                aria-selected={day === selected}
                aria-current={day === today ? "date" : undefined}
                onClick={() => onChoose(day)}
                className={cn(
                  "h-8.5 rounded-md border border-transparent tabular-nums transition-colors duration-150 -outline-offset-2 hover:bg-accent",
                  day.slice(0, 7) !== cursor.slice(0, 7) && "text-muted-foreground",
                  day === today && "border-muted-foreground font-medium",
                  day === selected && "border-transparent bg-primary font-medium text-primary-foreground hover:bg-primary/88",
                )}
              >
                {Number(day.slice(8))}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

type TimeFieldProps = { time: string | null; disabled: boolean; onChange: (time: string | null) => void };

/** Its own field, because the browser's one follows the system and may use a 12 hour clock. */
function TimeField({ time, disabled, onChange }: TimeFieldProps) {
  const [text, setText] = useState(time ?? "");
  const [refused, setRefused] = useState(false);
  const id = useId();
  function apply() {
    const next = parseTime(text);
    const empty = text.trim() === "";
    setRefused(!next && !empty);
    if (!next && !empty) return;
    setText(next ?? "");
    if (next !== time) onChange(next);
  }
  return (
    <div className="grid grid-cols-[1fr_6rem] items-center gap-x-3 gap-y-1.5 border-t pt-2.5">
      <label htmlFor={id} className={cn("pl-2", disabled && "text-muted-foreground")}>
        Time
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder="17:30"
        disabled={disabled}
        aria-invalid={refused || undefined}
        aria-describedby={refused ? `${id}-error` : undefined}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setRefused(false);
        }}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          apply();
        }}
        className={cn(field, "tabular-nums")}
      />
      {refused && (
        <p id={`${id}-error`} role="alert" className="col-span-2 text-meta text-destructive">
          That is not a time. Try 9:30 or 17:00.
        </p>
      )}
    </div>
  );
}
