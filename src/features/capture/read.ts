import type { Priority, RepeatRule, TaskEdit } from "@/api";
import { hashtag, hashtagsIn, isTagName } from "@/lib/hashtags";
import { plainLine } from "@/lib/light-markdown";
import { kindOf, labels } from "./kind";
import { days, rhythms, startOfRule, times, type Phrase } from "./when";

export type Part = "due" | "priority";

/** What a captured text says. */
export interface Reading {
  kind: "note" | "task";
  /** As a task: the first line without the parts that were read out of it. */
  title: string;
  description: string;
  /** As a note: everything, without a word such as “note:” in front. */
  body: string;
  due: string | null;
  time: string | null;
  repeat: RepeatRule | null;
  priority: Priority | null;
  tags: string[];
}

export type Said = {
  /** I chose it, so nothing is guessed. */
  kind?: Reading["kind"] | null;
  /** Parts that are only words of the title. */
  leave?: readonly Part[];
};

const priorities: Phrase<Priority>[] = [
  { test: /(?<!\S)!(urgent|high|normal|low|[1-4])(?!\S)/i, read: ([, word = ""]) => (({ 1: "urgent", 2: "high", 3: "normal", 4: "low" })[word] ?? word.toLowerCase()) as Priority },
  { test: /(?:ไม่ด่วน|ไม่รีบ)(?:มาก|นะ)?/, read: () => "low" },
  { test: /(?<!รถ|ทาง|สาย)ด่วน(?:ที่สุด|มาก|!+)*/, read: () => "urgent" },
  { test: /สำคัญมาก/, read: () => "high" },
  { test: /(?<![\p{L}\p{N}_-])(?:urgent(?:ly)?|asap)(?![\p{L}\p{N}_-])\s*:?/iu, read: () => "urgent" },
  { test: /(?<![\p{L}\p{N}_-])(high|low) priority(?![\p{L}\p{N}_-])\s*:?/iu, read: ([, word = ""]) => word.toLowerCase() as Priority },
];

/** ๓๑ is 31. Every digit stays one character, so places in the text stay the same. */
const digits = (text: string) => text.replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50));

const LONG_TITLE = 200;

/** Reads a note or a task out of what was typed. `today` is the day that “tomorrow” counts from. */
export function read(typed: string, today: string, { kind: said = null, leave = [] }: Said = {}): Reading {
  const whole = typed.trim();
  const label = labels.find(({ test }) => test.test(whole));
  const body = label?.kind === "note" ? whole.replace(label.test, "") : whole;
  const [first = "", ...others] = (label ? whole.replace(label.test, "") : whole).split("\n");
  const line = plainLine(first) || first.trim();

  let rest = digits(line);
  /** Looks for one of the phrases and takes it out of the text. */
  function take<T>(phrases: Phrase<T>[]): T | null {
    for (const { test, read: value } of phrases) {
      const match = test.exec(rest);
      const found = match && value(match, today);
      if (!match || !found) continue;
      rest = `${rest.slice(0, match.index).trimEnd()} ${rest.slice(match.index + match[0].length).trimStart()}`.trim();
      return found;
    }
    return null;
  }

  const priority = leave.includes("priority") ? null : take(priorities);
  const timed = !leave.includes("due");
  const repeat = timed ? take(rhythms) : null;
  const day = timed ? take(days) : null;
  const time = timed ? take(times) : null;
  const due = day ?? (repeat ? startOfRule(repeat, today) : time ? today : null);

  const title = withoutTags(rest);
  const kind = said ?? label?.kind ?? kindOf(line, title, priority !== null || due !== null);
  const tags = [...new Map(hashtagsIn(whole).map((name) => [name.toLowerCase(), name])).values()];
  if (kind === "note") return { kind, title: line, description: "", body, due: null, time: null, repeat: null, priority: null, tags };

  const description = others.join("\n").trim();
  const found = { kind, body, due, time, repeat, priority, tags };
  // A text that is nothing but a date or a tag keeps it as its title.
  const name = title === "" ? line : line.startsWith(title.slice(0, 1)) ? title : `${title.slice(0, 1).toUpperCase()}${title.slice(1)}`;
  if (name.length <= LONG_TITLE) return { ...found, title: name, description };
  // Too much for a title, so the whole text goes below a shorter one.
  const cut = name.slice(0, 100);
  const space = cut.lastIndexOf(" ");
  return { ...found, title: `${cut.slice(0, space > 40 ? space : 100)}…`, description: whole };
}

/** Tags at the ends go. One inside the sentence is also one of its words: “get #milk and eggs”. */
function withoutTags(text: string): string {
  const words = text.split(/\s+/);
  const isTag = (word: string | undefined) => word !== undefined && new RegExp(`^${hashtag.source}[.,;]?$`, "u").test(word) && isTagName(word.slice(1));
  while (isTag(words.at(-1))) words.pop();
  while (isTag(words[0])) words.shift();
  return words
    .map((word) => (isTag(word) ? word.slice(1) : word))
    .join(" ")
    .replace(/^[\s,;:]+|[\s,;:]+$/g, "")
    .replace(/\s+([,;])/g, "$1");
}

/** The fields of the task, apart from its title. */
export const editsOf = ({ due, time, repeat, priority, tags, description }: Omit<Reading, "kind" | "title" | "body">): TaskEdit[] => [
  ...(priority ? [{ set: "priority", to: priority } as const] : []),
  ...(due ? [{ set: "due", to: due } as const] : []),
  ...(due && time ? [{ set: "dueTime", to: time } as const] : []),
  ...(due && repeat ? [{ set: "repeat", to: repeat } as const] : []),
  ...(description ? [{ set: "description", to: description } as const] : []),
  ...tags.map((name) => ({ set: "addTag", to: name }) as const),
];
