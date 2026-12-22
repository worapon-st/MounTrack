const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", options);
const weekday = part({ weekday: "long" });
const long = part({ day: "numeric", month: "long" });
const short = part({ day: "numeric", month: "short" });

/** Tuesday 22 December */
export function formatLongDay(date: Date): string {
  return `${weekday.format(date)} ${long.format(date)}`;
}

/** 22 Dec, with the year when it is not this one. */
export function formatDay(date: Date, today = new Date()): string {
  const day = short.format(date);
  return date.getFullYear() === today.getFullYear() ? day : `${day} ${date.getFullYear()}`;
}
