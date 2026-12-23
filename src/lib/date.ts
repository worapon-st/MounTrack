const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", options);
const weekday = part({ weekday: "long" });
const long = part({ day: "numeric", month: "long" });
const short = part({ day: "numeric", month: "short" });

/** Tuesday 22 December */
export function formatLongDay(date: Date): string {
  return `${weekday.format(date)} ${long.format(date)}`;
}

const time = part({ hour: "2-digit", minute: "2-digit" });
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** Days from `today` to `date`, counted on the calendar. */
export function daysBetween(today: Date, date: Date): number {
  return Math.round((startOfDay(date).getTime() - startOfDay(today).getTime()) / 86_400_000);
}

/** Today 08:00, Yesterday 08:00, then 5 Dec 08:00. */
export function formatMoment(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const day = { 0: "Today", [-1]: "Yesterday" }[daysBetween(now, date)] ?? formatDay(date, now);
  return `${day} ${time.format(date)}`;
}

/** 22 Dec, with the year when it is not this one. */
export function formatDay(date: Date, today = new Date()): string {
  const day = short.format(date);
  return date.getFullYear() === today.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}

/** 08:00 on my own clock. */
export const formatTime = (moment: string | number): string => time.format(new Date(moment));
