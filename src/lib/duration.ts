const unit = { m: 1, h: 60, d: 480 } as const;

/** Reads 90, 45m, 1h 30m, 1h30, 1.5h or 2d (a day is 8 hours) as minutes. Null when it is none of these. */
export function parseDuration(text: string): number | null {
  const clean = text.trim().toLowerCase().replace(/h\s*(\d+)$/, "h $1m");
  if (/^\d+$/.test(clean)) return Number(clean) || null;
  const parts = [...clean.matchAll(/(\d+(?:[.,]\d+)?)\s*(d|h|m)[a-z]*/g)];
  if (parts.length === 0 || clean.replace(/(\d+(?:[.,]\d+)?)\s*(d|h|m)[a-z]*/g, "").trim() !== "") return null;
  const minutes = parts.reduce((sum, [, amount = "", name]) => sum + Number(amount.replace(",", ".")) * unit[name as keyof typeof unit], 0);
  return Math.round(minutes) || null;
}

/** 45m, 4h, 1h 30m */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours}h`, (rest > 0 || hours === 0) && `${rest}m`].filter(Boolean).join(" ");
}
