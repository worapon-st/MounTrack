import type { RepeatRule } from "@/api";
import { addDays, dayNumber, lastDayOf, weekdayOf } from "./calendar";

/**
 * Which day comes next. The service has the same rules in `recurrence.rs`, and
 * `recurrence.cases.json` holds both to the same answers.
 */

/** The first day of the rule after `after`, counted from the period of `from`. Null past the year 9999. */
export function nextDay(rule: RepeatRule, from: string, after: string): string | null {
  const step = Math.max(rule.interval, 1);
  const turns = (passed: number, day: (turn: number) => string | undefined) => {
    const first = Math.floor(Math.max(passed, 0) / step) * step;
    return [first, first + step].map(day).find((found) => found !== undefined && found > after) ?? null;
  };
  const [year, month] = parts(from);
  const [lastYear, lastMonth] = parts(after);
  switch (rule.every) {
    case "day":
      return turns(daysFrom(from, after), (turn) => real(addDays(from, turn)));
    case "week": {
      const monday = addDays(from, -weekdayOf(from));
      return turns(Math.floor(daysFrom(monday, after) / 7), (turn) =>
        rule.days
          .map((day) => real(addDays(monday, turn * 7 + day)))
          .filter((day) => day !== undefined && day > after)
          .sort()
          .at(0),
      );
    }
    case "month":
      return turns((lastYear - year) * 12 + lastMonth - month, (turn) => {
        const months = month - 1 + turn;
        return inMonth(year + Math.floor(months / 12), (months % 12) + 1, rule.day);
      });
    case "year":
      return turns(lastYear - year, (turn) => inMonth(year + turn, rule.month, rule.day));
  }
}

/** The day a task gets when it has no date yet. It can be today. */
export const firstDay = (rule: RepeatRule, today: string) => nextDay(rule, today, addDays(today, -1));

const parts = (key: string) => key.split("-").map(Number) as [number, number, number];
/** A five digit year does not fit the way days are written. */
const real = (key: string) => (key.length === 10 ? key : undefined);
const daysFrom = (from: string, to: string) => dayNumber(to) - dayNumber(from);

function inMonth(year: number, month: number, day: number): string | undefined {
  if (year > 9999) return undefined;
  const start = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
  return `${start}-${String(Math.min(day, lastDayOf(`${start}-01`))).padStart(2, "0")}`;
}

export const shortDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const longDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Every week on Mon and Thu, Every 3 months on day 31. */
export function describeRule(rule: RepeatRule): string {
  const every = rule.interval === 1 ? `Every ${rule.every}` : `Every ${rule.interval} ${rule.every}s`;
  switch (rule.every) {
    case "day":
      return every;
    case "week": {
      if (rule.days.length === 7) return rule.interval === 1 ? "Every day" : `${every} on all days`;
      if (rule.days.join() === "0,1,2,3,4") return rule.interval === 1 ? "Every weekday" : `${every} on weekdays`;
      return `${every} on ${rule.days.map((day) => shortDays[day]).join(", ").replace(/, (\w+)$/, " and $1")}`;
    }
    case "month":
      return `${every} on day ${rule.day}`;
    case "year":
      return `${every} on ${rule.day} ${monthNames[rule.month - 1] ?? ""}`;
  }
}
