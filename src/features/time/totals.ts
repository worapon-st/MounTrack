import type { TimeEntry } from "@/api";
import { addDays, dayOf, startOf } from "@/lib/calendar";
import { formatDuration } from "@/lib/duration";

/** The part of an entry that was on one day. */
export interface Stretch {
  taskId: string;
  day: string;
  seconds: number;
}

const moment = (iso: string) => new Date(iso).getTime();

/** How long an entry is, or how long the timer has run by now. It never goes below zero, whatever the clock does. */
export const secondsOf = ({ startedAt, endedAt }: Pick<TimeEntry, "startedAt" | "endedAt">, now = Date.now()): number =>
  Math.max(0, (endedAt ? moment(endedAt) : now) - moment(startedAt)) / 1000;

/** Work past midnight counts for both days, cut where the day changes on my own clock. */
export function stretches(entries: readonly TimeEntry[], now = Date.now()): Stretch[] {
  return entries.flatMap(({ taskId, startedAt, endedAt }) => {
    const found: Stretch[] = [];
    const end = endedAt ? moment(endedAt) : now;
    let start = moment(startedAt);
    while (start < end) {
      const day = dayOf(new Date(start).toISOString());
      const until = Math.min(end, startOf(addDays(day, 1)).getTime());
      found.push({ taskId, day, seconds: (until - start) / 1000 });
      start = until;
    }
    return found;
  });
}

/** Adds up the seconds by whatever `key` answers with. */
export function sumBy(all: readonly Stretch[], key: (stretch: Stretch) => string): Map<string, number> {
  const sums = new Map<string, number>();
  for (const stretch of all) sums.set(key(stretch), (sums.get(key(stretch)) ?? 0) + stretch.seconds);
  return sums;
}

export const total = (all: readonly Stretch[]) => all.reduce((sum, { seconds }) => sum + seconds, 0);

/** 2h 12m. Something short is still one minute, and nothing is 0m. */
export const formatSpent = (seconds: number) => formatDuration(seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0);

/** 42:18, and 1:02:05 after an hour. */
export function formatClock(seconds: number): string {
  const whole = Math.floor(seconds);
  const pad = (value: number) => String(value).padStart(2, "0");
  const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60];
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}
