import type { RepeatRule } from "@/api";
import { addDays, addMonths, lastDayOf, parseDay, weekdayOf } from "@/lib/calendar";
import { firstDay } from "@/lib/recurrence";

/** Words for a day, a time or a rhythm inside a sentence, in Thai and English. */

export type Phrase<T> = { test: RegExp; read: (match: RegExpExecArray, today: string) => T | null };

/** English words stand on their own. Thai is written without spaces, so its words can touch. */
const START = String.raw`(?<![\p{L}\p{M}\p{N}_/.#-])`;
const END = String.raw`(?![\p{L}\p{M}\p{N}_/-]|[.:]\d)`;
const en = (source: string) => new RegExp(START + source + END, "iu");
const th = (source: string) => new RegExp(source, "u");
/** A number that is not a part of a longer one. */
const N = String.raw`(?<![\d.,:/])(\d{1,2})(?![\d:/]|[.,]\d)`;

const enWeekdays = String.raw`(mon|tues?|wed|thur?s?|fri|sat|sun)(?:day|nesday|sday|rsday|urday)?`;
const enFull = "(monday|tuesday|wednesday|thursday|friday|saturday|sunday)";
const enMonths =
  "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)";
const thWeekdays = ["จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์", "เสาร์", "อาทิตย์"];
const thDay = "(จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)(?:บดี|ฯ)?";
const thMonths: [string, string][] = [
  ["มกราคม", "ม.ค."], ["กุมภาพันธ์", "ก.พ."], ["มีนาคม", "มี.ค."], ["เมษายน", "เม.ย."], ["พฤษภาคม", "พ.ค."], ["มิถุนายน", "มิ.ย."],
  ["กรกฎาคม", "ก.ค."], ["สิงหาคม", "ส.ค."], ["กันยายน", "ก.ย."], ["ตุลาคม", "ต.ค."], ["พฤศจิกายน", "พ.ย."], ["ธันวาคม", "ธ.ค."],
];
const thMonth = `(${thMonths.map(([long, short]) => `${long}|${short.replace(".", String.raw`\.?`).replace(/\.$/, String.raw`\.?`)}`).join("|")})`;
const thNumbers: Record<string, number> = { หนึ่ง: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9, สิบเอ็ด: 11, สิบ: 10 };
const thNumber = String.raw`((?<!\d)\d{1,2}(?!\d)|${Object.keys(thNumbers).join("|")})`;

const before = String.raw`(?:(?:due|on|by|before|until|till|for)\s+)`;
const thBefore = "(?:ก่อน|ภายใน|ไม่เกิน|ใน|ตอน)?\\s*(?:วันที่\\s*)?";

const number = (text = "") => thNumbers[text] ?? Number(text);
const enWeekday = (text = "") => ["mo", "tu", "we", "th", "fr", "sa", "su"].indexOf(text.slice(0, 2).toLowerCase());
const thMonthOf = (text: string) => thMonths.findIndex(([long, short]) => long === text || short.replaceAll(".", "") === text.replaceAll(".", "")) + 1;
/** The Buddhist calendar is 543 years ahead. “70” is 2570. */
const yearOf = (text: string | undefined) => (!text ? "" : text.length === 2 ? ` ${Number(text) + 1957}` : ` ${Number(text) > 2400 ? Number(text) - 543 : text}`);

const nextWeekday = (day: number, today: string) => addDays(today, ((day - weekdayOf(today) + 6) % 7) + 1);
/** The day in the week after this one. */
const inNextWeek = (day: number, today: string) => addDays(today, 7 - weekdayOf(today) + day);
const dayOfMonth = (day: number, today: string) => {
  for (let ahead = 0; ahead < 3; ahead += 1) {
    const first = addMonths(`${today.slice(0, 8)}01`, ahead);
    const key = `${first.slice(0, 8)}${String(day).padStart(2, "0")}`;
    if (day >= 1 && day <= lastDayOf(first) && key >= today) return key;
  }
  return null;
};
const endOfMonth = (key: string) => `${key.slice(0, 8)}${lastDayOf(key)}`;
const ahead = (count: number, unit: string, today: string) =>
  /^(m|เดือน)/i.test(unit) ? addMonths(today, count) : addDays(today, count * (/^(w|ส|อ)/i.test(unit) ? 7 : 1));
const known = (day: string) => (_: RegExpExecArray, today: string) => parseDay(day, today);

export const days: Phrase<string>[] = [
  // Thai
  { test: th(String.raw`${thBefore}${N}\s*${thMonth}(?:\s*(?:พ\.?ศ\.?\s*)?(\d{4}|\d{2})(?!\d|[:.]\d|\s*(?:โมง|น\.|ทุ่ม)))?`), read: ([, day, month = "", year], today) => parseDay(`${day}/${thMonthOf(month)}${yearOf(year)}`, today) },
  { test: th(`(?:ก่อน|ภายใน|ไม่เกิน|ใน)?(?:ช่วง|ตอน)?(?:วันนี้|คืนนี้|เย็นนี้|บ่ายนี้|เช้านี้)`), read: known("today") },
  { test: th(`(?:ก่อน|ภายใน|ไม่เกิน|ใน)?(?:วัน)?พรุ่งนี้(?:ตอน)?(?:เช้า|เย็น|ค่ำ)?`), read: known("tomorrow") },
  { test: th(`(?:ก่อน|ภายใน|ไม่เกิน|ใน)?(?:วัน)?มะรืน(?:นี้)?`), read: known("+2") },
  { test: th(`${thBefore}วัน${thDay}\\s*(?:หน้า|สัปดาห์หน้า|อาทิตย์หน้า)`), read: ([, day = ""], today) => inNextWeek(thWeekdays.indexOf(day), today) },
  { test: th(`${thBefore}(?:วัน${thDay}(?:ที่จะถึง)?(?:นี้)?|${thDay}(?:ที่จะถึง)?นี้)`), read: ([, one, two], today) => (two === "อาทิตย์" ? null : nextWeekday(thWeekdays.indexOf(one ?? two ?? ""), today)) },
  { test: th(`${thBefore}(?:สัปดาห์|อาทิตย์)หน้า`), read: (_, today) => inNextWeek(0, today) },
  { test: th(`${thBefore}(?:สุดสัปดาห์|เสาร์อาทิตย์)(?:นี้)?`), read: known("sat") },
  { test: th(`${thBefore}(?:สิ้นเดือน|ปลายเดือน)หน้า`), read: (_, today) => endOfMonth(addMonths(today, 1)) },
  { test: th(`${thBefore}(?:สิ้นเดือน|ปลายเดือน)(?:นี้)?`), read: (_, today) => endOfMonth(today) },
  { test: th(`${thBefore}(?:ต้น)?เดือนหน้า`), read: (_, today) => `${addMonths(today, 1).slice(0, 8)}01` },
  { test: th(`${thBefore}(?:สิ้นปี|ปลายปี)(?:นี้)?(?!หน้า)`), read: (_, today) => `${today.slice(0, 4)}-12-31` },
  { test: th(String.raw`(?:อีก|ภายใน|ใน)\s*${thNumber}\s*(วัน|สัปดาห์|อาทิตย์|เดือน)(?:ข้างหน้า)?`), read: ([, count, unit = ""], today) => ahead(number(count), unit, today) },
  { test: th(String.raw`(?:ก่อน|ภายใน|ไม่เกิน)?\s*วันที่\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?`), read: ([, day, month, year], today) => parseDay(`${day}/${month}${yearOf(year)}`, today) },
  { test: th(String.raw`(?:ก่อน|ภายใน|ไม่เกิน)?\s*วันที่\s*${N}`), read: ([, day], today) => dayOfMonth(Number(day), today) },
  // English
  { test: en(String.raw`${before}?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?${enMonths}\.?(?:,?\s+(\d{4}))?`), read: ([, day, month = "", year], today) => parseDay(`${day} ${month.slice(0, 3)}${yearOf(year)}`, today) },
  { test: en(String.raw`${before}?${enMonths}\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?`), read: ([, month = "", day, year], today) => parseDay(`${day} ${month.slice(0, 3)}${yearOf(year)}`, today) },
  { test: en(String.raw`${before}?(\d{4}-\d{1,2}-\d{1,2})`), read: ([, day = ""], today) => parseDay(day, today) },
  { test: en(String.raw`${before}?(\d{1,2}\/\d{1,2})\/(\d{4})`), read: ([, day, year], today) => parseDay(`${day}${yearOf(year)}`, today) },
  { test: en(String.raw`${before}(\d{1,2}\/\d{1,2})`), read: ([, day = ""], today) => parseDay(day, today) },
  { test: en(`${before}?(?:today|tonight|this (?:morning|afternoon|evening))`), read: known("today") },
  { test: en(`${before}?the day after tomorrow`), read: known("+2") },
  { test: en(`${before}?(?:tomorrow|tmrw?)(?: (?:morning|afternoon|evening|night))?`), read: known("tomorrow") },
  { test: en(`${before}?next ${enWeekdays}`), read: ([, day], today) => inNextWeek(enWeekday(day), today) },
  { test: en(`${before}?(?:this |coming )?${enFull}(?: (?:morning|afternoon|evening|night))?`), read: ([, day], today) => nextWeekday(enWeekday(day), today) },
  { test: en(`(?:${before}|this |coming )${enWeekdays}`), read: ([, day], today) => nextWeekday(enWeekday(day), today) },
  { test: en(`${before}?(?:tue|tues|thu|thur|thurs|fri)`), read: ([day], today) => nextWeekday(enWeekday(day.trim().split(/\s+/).at(-1)), today) },
  // “sat” and “sun” are words too, unless they are written as names with a time or nothing after them.
  { test: new RegExp(`${START}(Mon|Wed|Sat|Sun)(?=\\s*$|\\s+(?:at\\s+)?\\d|\\s*[,#!])`, "u"), read: ([, day], today) => nextWeekday(enWeekday(day), today) },
  { test: en(`(?:${before}|over )?(?:this|the) weekend`), read: known("sat") },
  { test: en(`${before}?next week`), read: (_, today) => inNextWeek(0, today) },
  { test: en(`${before}?next month`), read: (_, today) => `${addMonths(today, 1).slice(0, 8)}01` },
  { test: en(`(?:${before}|at )?(?:the )?end of (?:the |this )?week`), read: (_, today) => addDays(today, 6 - weekdayOf(today)) },
  { test: en(`(?:${before}|at )?(?:the )?end of (?:the |this )?month`), read: (_, today) => endOfMonth(today) },
  { test: en(`(?:${before}|at )?(?:the )?end of (?:the |this )?year`), read: (_, today) => `${today.slice(0, 4)}-12-31` },
  { test: en(String.raw`(?:with)?in (\d{1,3}|an?|one|two|three) (day|week|month)s?`), read: ([, count = "", unit = ""], today) => ahead({ a: 1, an: 1, one: 1, two: 2, three: 3 }[count.toLowerCase()] ?? Number(count), unit, today) },
  { test: en(String.raw`${before}the (\d{1,2})(?:st|nd|rd|th)`), read: ([, day], today) => dayOfMonth(Number(day), today) },
];

const clock = (hour: number, minute = 0) => (hour < 24 && minute < 60 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : null);
const half = (word: string | undefined) => (word ? 30 : 0);
const thAt = "(?:ตอน|เวลา|ก่อน|ประมาณ)?\\s*";

export const times: Phrase<string>[] = [
  { test: en(String.raw`(?:(?:at|by|before|from)\s+)?(\d{1,2})(?:[:.](\d{2}))?\s?([ap])\.?m\.?`), read: ([, hour, minute, half = ""]) => (Number(hour) > 12 ? null : clock((Number(hour) % 12) + (half.toLowerCase() === "p" ? 12 : 0), Number(minute ?? 0))) },
  { test: th(String.raw`${thAt}(?<![\d:.\/])([01]?\d|2[0-3])[:.](\d{2})\s*(?:น\.|นาฬิกา)`), read: ([, hour, minute]) => clock(Number(hour), Number(minute)) },
  { test: th(String.raw`${thAt}(?<![\d:.\/])([01]?\d|2[0-3])\s*(?:น\.|นาฬิกา)`), read: ([, hour]) => clock(Number(hour)) },
  { test: th(String.raw`(?:(?:\bat|\bby|ตอน|เวลา|ก่อน|ประมาณ)\s*)?(?<![\d:.\/])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])`), read: ([, hour, minute]) => clock(Number(hour), Number(minute)) },
  { test: th(`${thAt}เที่ยง(?!คืน)(?:วัน|ตรง)?(ครึ่ง)?`), read: ([, more]) => clock(12, half(more)) },
  { test: th(`${thAt}ตี\\s*${thNumber}(ครึ่ง)?`), read: ([, hour, more]) => (number(hour) > 5 ? null : clock(number(hour), half(more))) },
  { test: th(`${thAt}บ่าย\\s*${thNumber}(?:\\s*โมง)?(?:เย็น)?(ครึ่ง)?`), read: ([, hour, more]) => (number(hour) > 5 ? null : clock(12 + number(hour), half(more))) },
  { test: th(`${thAt}บ่ายโมง(?:ตรง)?(ครึ่ง)?`), read: ([, more]) => clock(13, half(more)) },
  { test: th(`${thAt}${thNumber}\\s*ทุ่ม(?:ตรง)?(ครึ่ง)?`), read: ([, hour, more]) => (number(hour) > 5 ? null : clock(18 + number(hour), half(more))) },
  { test: th(`${thAt}${thNumber}\\s*โมง(เช้า|เย็น)?(?:ตรง)?(ครึ่ง)?`), read: ([, hour, part, more]) => clock(number(hour) + (part === "เย็น" || (!part && number(hour) < 6) ? 12 : 0), half(more)) },
  { test: en("(?:at )?noon"), read: () => "12:00" },
  // “at 3” is in the afternoon.
  { test: new RegExp(String.raw`${START}at (\d{1,2})(?=\s*$|\s*[,.;#!])`, "iu"), read: ([, hour]) => clock(Number(hour) + (Number(hour) > 0 && Number(hour) < 7 ? 12 : 0)) },
];

const units = { d: "day", ว: "day", w: "week", ส: "week", อ: "week", m: "month", เ: "month", y: "year", ป: "year" } as const;

function every(count: string | undefined, unit: string, today: string): RepeatRule | null {
  const interval = Number(count ?? 1);
  const kind = units[unit[0]?.toLowerCase() as keyof typeof units];
  const [, month, day] = today.split("-").map(Number);
  if (interval < 1 || !month || !day) return null;
  if (kind === "week") return { every: kind, interval, days: [weekdayOf(today)] };
  if (kind === "month") return { every: kind, interval, day };
  if (kind === "year") return { every: kind, interval, month, day };
  return { every: kind, interval };
}
const weekly = (days: number[]): RepeatRule => ({ every: "week", interval: 1, days: [...new Set(days)].sort() });

export const rhythms: Phrase<RepeatRule>[] = [
  { test: th("ทุก\\s*ๆ?\\s*วันทำงาน"), read: () => weekly([0, 1, 2, 3, 4]) },
  { test: th(String.raw`ทุก\s*ๆ?\s*วันที่\s*${N}(?:\s*ของเดือน)?`), read: ([, day]) => (Number(day) > 31 ? null : { every: "month", interval: 1, day: Number(day) }) },
  { test: th("ทุก\\s*ๆ?\\s*สิ้นเดือน"), read: () => ({ every: "month", interval: 1, day: 31 }) },
  { test: th(`ทุก\\s*ๆ?\\s*วัน${thDay}(?:\\s*(?:และ|กับ|,)?\\s*(?:วัน)?${thDay})?`), read: ([, one, two]) => weekly([one, two].flatMap((day) => (day ? [thWeekdays.indexOf(day)] : []))) },
  { test: th(String.raw`ทุก\s*ๆ?\s*(\d{1,2})?\s*(วัน|สัปดาห์|อาทิตย์|เดือน|ปี)`), read: ([, count, unit = ""], today) => every(count, unit, today) },
  { test: en("(?:every|each) (?:weekday|workday)"), read: () => weekly([0, 1, 2, 3, 4]) },
  { test: en(String.raw`(?:every|each) ${enWeekdays}s?(?:(?:,? and |, ?)${enWeekdays}s?)?(?:(?:,? and |, ?)${enWeekdays}s?)?`), read: (match) => weekly(match.slice(1).flatMap((day?: string) => (day ? [enWeekday(day)] : []))) },
  { test: en(String.raw`(?:every|each) month on the (\d{1,2})(?:st|nd|rd|th)?`), read: ([, day]) => (Number(day) > 31 ? null : { every: "month", interval: 1, day: Number(day) }) },
  { test: en("every other (day|week|month|year)"), read: ([, unit = ""], today) => every("2", unit, today) },
  { test: en(String.raw`(?:every|each) (?:(\d{1,2}) )?(day|week|month|year)s?`), read: ([, count, unit = ""], today) => every(count, unit, today) },
  { test: en("(daily|weekly|monthly|yearly)(?=[.!]?\\s*(?:at |$|#))"), read: ([, unit = ""], today) => every("1", unit, today) },
];

export const startOfRule = (rule: RepeatRule, today: string) => firstDay(rule, today);
