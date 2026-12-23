import { useId, useState } from "react";
import type { Repeat, RepeatRule } from "@/api";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDue, weekdayOf } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { firstDay, longDays, monthNames, nextDay, shortDays } from "@/lib/recurrence";
import { useToday } from "@/lib/use-today";

type RepeatPickerProps = {
  value: Repeat | null;
  /** The due date it has now. The choices start from that day. */
  due: string | null;
  onPick: (rule: RepeatRule | null) => void;
};

const units = ["day", "week", "month", "year"] as const;
type Unit = (typeof units)[number];

const field =
  "h-8.5 rounded-md border border-input bg-background px-3 text-center tabular-nums transition-colors duration-150 hover:border-muted-foreground aria-invalid:border-destructive";

/** A quick rule, or every so many days, weeks, months or years, with the days it gives. */
export function RepeatPicker({ value, due, onPick }: RepeatPickerProps) {
  const today = useToday();
  const start = value?.date ?? due ?? today;
  const rule = value?.rule;
  const [unit, setUnit] = useState<Unit>(rule?.every ?? "week");
  const [interval, setInterval] = useState(String(rule?.interval ?? 1));
  const [days, setDays] = useState(rule?.every === "week" ? rule.days : [weekdayOf(start)]);
  const [day, setDay] = useState(String(rule && "day" in rule ? rule.day : Number(start.slice(8))));
  const [month, setMonth] = useState(rule?.every === "year" ? rule.month : Number(start.slice(5, 7)));
  const helpId = useId();

  const every = whole(interval, 999);
  const onDay = whole(day, unit === "year" ? daysIn(month) : 31);
  const made = make(unit, every, days, onDay, month);
  const wrong =
    every === null
      ? "Repeat every 1 to 999."
      : unit === "week" && days.length === 0
        ? "Choose at least one day of the week."
        : (unit === "month" || unit === "year") && onDay === null
          ? "That day is not in the month."
          : null;

  const from = due ?? today;
  const quick: [string, RepeatRule][] = [
    ["Daily", { every: "day", interval: 1 }],
    ["Weekdays", { every: "week", interval: 1, days: [0, 1, 2, 3, 4] }],
    ["Weekly", { every: "week", interval: 1, days: [weekdayOf(from)] }],
    ["Monthly", { every: "month", interval: 1, day: Number(from.slice(8)) }],
  ];

  return (
    <form
      noValidate
      aria-label="Repeat"
      className="grid w-80 max-w-full gap-3 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (made && !wrong) onPick(made);
      }}
    >
      <div className="flex justify-between">
        {quick.map(([name, choice]) => (
          <Button key={name} size="sm" className="px-2.5" onClick={() => onPick(choice)}>
            {name}
          </Button>
        ))}
      </div>
      <div className="flex items-center gap-2.5 border-t pt-3">
        <span className="pl-1">Every</span>
        <input
          autoFocus
          aria-label="How many"
          aria-invalid={every === null || undefined}
          aria-describedby={helpId}
          inputMode="numeric"
          autoComplete="off"
          value={interval}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setInterval(event.target.value)}
          className={cn(field, "w-16")}
        />
        <Select
          label="Unit"
          className="flex-1"
          value={unit}
          options={units.map((name) => ({ value: name, label: every === 1 ? name : `${name}s` }))}
          onValueChange={(next) => setUnit(next as Unit)}
        />
      </div>
      {unit === "week" && (
        <div role="group" aria-label="On these days" className="grid grid-cols-7 gap-1">
          {shortDays.map((name, index) => (
            <button
              key={name}
              type="button"
              aria-pressed={days.includes(index)}
              aria-label={longDays[index]}
              onClick={() => setDays((now) => (now.includes(index) ? now.filter((on) => on !== index) : [...now, index].sort()))}
              className="press h-8.5 rounded-md border text-meta transition-colors duration-150 hover:bg-accent aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:font-medium aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/88"
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {(unit === "month" || unit === "year") && (
        <div className="flex items-center gap-2.5">
          <span className="pl-1">On day</span>
          <input
            aria-label="Day of the month"
            aria-invalid={onDay === null || undefined}
            aria-describedby={helpId}
            inputMode="numeric"
            autoComplete="off"
            value={day}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setDay(event.target.value)}
            className={cn(field, "w-16")}
          />
          {unit === "year" && (
            <Select
              label="Month"
              className="flex-1"
              value={String(month)}
              options={monthNames.map((name, index) => ({ value: String(index + 1), label: name }))}
              onValueChange={(next) => setMonth(Number(next))}
            />
          )}
        </div>
      )}
      <p id={helpId} role={wrong ? "alert" : undefined} className={cn("px-1 text-meta", wrong ? "text-destructive" : "text-muted-foreground")}>
        {wrong ?? (made && preview(made, due, value, today))}
      </p>
      <div className="flex justify-end gap-2">
        {value && <Button onClick={() => onPick(null)}>Stop repeating</Button>}
        <Button type="submit" variant="primary" disabled={wrong !== null}>
          Repeat
        </Button>
      </div>
    </form>
  );
}

function whole(text: string, most: number): number | null {
  const number = /^\d+$/.test(text.trim()) ? Number(text) : 0;
  return number >= 1 && number <= most ? number : null;
}
/** 29 for February, because the rule holds for leap years too. */
const daysIn = (month: number) => new Date(2028, month, 0).getDate();

function make(unit: Unit, interval: number | null, days: number[], day: number | null, month: number): RepeatRule | null {
  if (interval === null) return null;
  if (unit === "day") return { every: "day", interval };
  if (unit === "week") return { every: "week", interval, days };
  if (day === null) return null;
  return unit === "month" ? { every: "month", interval, day } : { every: "year", interval, month, day };
}

/** The days that come, so a rule can be checked before it is saved. */
function preview(rule: RepeatRule, due: string | null, now: Repeat | null, today: string): string {
  const same = now !== null && JSON.stringify(now.rule) === JSON.stringify(rule);
  const first = due ?? firstDay(rule, today);
  if (!first) return "";
  const from = same ? now.date : first;
  const next = nextDay(rule, from, [from, first, today].sort().at(-1) ?? first);
  const start = due ? `Due ${formatDue(first, today)}.` : `First due ${formatDue(first, today)}.`;
  const short = rule.every === "month" && rule.day > 28 ? " A shorter month uses its last day." : "";
  return next ? `${start} When it is done, the next is due ${formatDue(next, today)}.${short}` : start;
}
