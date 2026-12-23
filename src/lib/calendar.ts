/**
 * Days as `YYYY-MM-DD` text, the way they are stored. Every date here is built
 * from local parts at noon, so neither a time zone nor a clock change moves it.
 */

const pad = (value: number, length = 2) => String(value).padStart(length, "0");
const toKey = (date: Date) => `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const split = (key: string) => {
  const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
  return { year, month, day };
};

export function toDate(key: string): Date {
  const { year, month, day } = split(key);
  return new Date(year, month - 1, day, 12);
}

/** The key of a day that exists, or null for the likes of 31 February. */
function checked(year: number, month: number, day: number): string | null {
  const date = new Date(year, month - 1, day, 12);
  return date.getMonth() === month - 1 && date.getDate() === day ? toKey(date) : null;
}

export function todayKey(now = new Date()): string {
  return toKey(now);
}

/** The day a stored moment fell on, on my own calendar. */
export function dayOf(iso: string): string {
  return toKey(new Date(iso));
}

export function addDays(key: string, days: number): string {
  const { year, month, day } = split(key);
  return toKey(new Date(year, month - 1, day + days, 12));
}

/** The same day in another month, or that month's last day when it is shorter. */
export function addMonths(key: string, months: number): string {
  const { year, month, day } = split(key);
  const last = new Date(year, month + months, 0, 12);
  return toKey(new Date(last.getFullYear(), last.getMonth(), Math.min(day, last.getDate()), 12));
}

/** 0 for Monday to 6 for Sunday. */
export function weekdayOf(key: string): number {
  return (toDate(key).getDay() + 6) % 7;
}

/** The six weeks, Monday first, that show the month of `key`. */
export function monthGrid(key: string): string[][] {
  const first = `${key.slice(0, 8)}01`;
  const start = addDays(first, -weekdayOf(first));
  return Array.from({ length: 6 }, (_, week) => Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)));
}

const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const named: Record<string, number> = { today: 0, tomorrow: 1, yesterday: -1 };

/** "fri", "tues" and "friday" all count, "f" does not. */
const findName = (names: string[], text: string) => (text.length < 3 ? -1 : names.findIndex((name) => name.startsWith(text)));

/** Reads what people type for a day. Null means it is not one. */
export function parseDay(input: string, today: string): string | null {
  const text = input.trim().toLowerCase().replace(/\s+/g, " ");
  if (Object.hasOwn(named, text)) return addDays(today, named[text] ?? 0);

  const weekday = findName(weekdays, text);
  if (weekday >= 0) return addDays(today, (weekday - weekdayOf(today) + 6) % 7 + 1);

  const ahead = /^\+(\d{1,4})$/.exec(text);
  if (ahead) return addDays(today, Number(ahead[1]));

  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) return checked(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const dayMonth = /^(\d{1,2})(?:\/(\d{1,2})| ?([a-z]+))(?:[ /](\d{4}))?$/.exec(text);
  if (!dayMonth) return null;
  const [, day, number, name, year] = dayMonth;
  const month = number ? Number(number) : findName(months, name ?? "") + 1;
  if (month < 1 || month > 12) return null;
  if (year) return checked(Number(year), month, Number(day));
  // Without a year it is the next one that has the day, so 29 February can be years away.
  for (let ahead = 0; ahead <= 8; ahead += 1) {
    const key = checked(split(today).year + ahead, month, Number(day));
    if (key && key >= today) return key;
  }
  return null;
}

/** Reads "9", "930", "9:30" and "17.30" as `HH:MM`. Null means it is not a time. */
export function parseTime(input: string): string | null {
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(input.trim());
  if (!match) return null;
  const [hour, minute] = [Number(match[1]), Number(match[2] ?? 0)];
  return hour < 24 && minute < 60 ? `${pad(hour)}:${pad(minute)}` : null;
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("en-GB", options);
  return (key: string) => formatter.format(toDate(key));
};
const shortWeekday = format({ weekday: "short" });
const shortDay = format({ day: "numeric", month: "short" });
const longWeekday = format({ weekday: "long" });
const longDay = format({ day: "numeric", month: "long", year: "numeric" });
/** Mon */
export const formatWeekday = shortWeekday;
/** 1 Jan */
export const formatShortDay = shortDay;
/** December */
export const formatMonthName = format({ month: "long" });
/** December 2026 */
export const formatMonth = format({ month: "long", year: "numeric" });
/** Friday 25 December 2026 */
export const formatFullDay = (key: string) => `${longWeekday(key)} ${longDay(key)}`;

const NEAR = 180;

/** 25 Dec, with the year only when it could be mistaken. */
function formatNear(key: string, today: string): string {
  const near = split(key).year === split(today).year || (key < addDays(today, NEAR) && key > addDays(today, -NEAR));
  return near ? shortDay(key) : `${shortDay(key)} ${split(key).year}`;
}

/** Fri 25 Dec, for a day in a history, where it is about then and not about now. */
export const formatPlainDay = (key: string, today: string) => `${shortWeekday(key)} ${formatNear(key, today)}`;

/** Today, Tomorrow or Yesterday, then Fri 25 Dec. */
export function formatDue(key: string, today: string): string {
  if (key === today) return "Today";
  if (key === addDays(today, 1)) return "Tomorrow";
  if (key === addDays(today, -1)) return "Yesterday";
  return formatPlainDay(key, today);
}

/** 14 Dec to 3 Jan */
export const formatRange = (from: string, to: string, today: string) => `${formatNear(from, today)} to ${formatNear(to, today)}`;

/** How many days the month of this day has. */
export function lastDayOf(key: string): number {
  const { year, month } = split(key);
  return new Date(year, month, 0, 12).getDate();
}

/** Days since 1970, to count how far two days are apart. */
export const dayNumber = (key: string): number => Date.parse(`${key}T00:00:00Z`) / 86_400_000;

/** The first moment of a day on my own clock. */
export function startOf(key: string): Date {
  const { year, month, day } = split(key);
  return new Date(year, month - 1, day);
}

/** The same as `parseDay`, for something that has happened: “fri” and “20 dec” are the last ones, not the next. */
export function parsePastDay(input: string, today: string): string | null {
  const day = parseDay(input, today);
  if (!day || day <= today || /\d{4}|^\s*\+|tomorrow/i.test(input)) return day;
  return /\d/.test(input) ? addMonths(day, -12) : addDays(day, -7);
}
