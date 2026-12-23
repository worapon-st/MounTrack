import { hashtag, isTagName } from "./hashtags";
import type { LinkKind, LinkTarget } from "./links";

/**
 * Markdown as people use it in short notes, as plain data. Docs have the real
 * editor. This is for reading hundreds of small texts at once. What it does not
 * know stays as it was typed, and nothing here ever becomes HTML.
 */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string }
  | { kind: "tag"; name: string }
  | { kind: "link"; url: string; text: string }
  | { kind: "item"; target: LinkTarget }
  | { kind: "bold" | "italic" | "strike"; inside: Inline[] };

export type Block =
  | { kind: "text"; inside: Inline[] }
  | { kind: "heading"; inside: Inline[] }
  | { kind: "quote"; inside: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "list"; items: { mark: string; done: boolean | null; depth: number; inside: Inline[] }[] };

const patterns: { kind: Exclude<Inline["kind"], "text">; test: RegExp }[] = [
  { kind: "code", test: /`([^`\n]+)`/g },
  { kind: "item", test: /!?\[\[(task|doc|list):([A-Za-z0-9-]+)\\?\|([^\n]*?)\]\]/g },
  { kind: "link", test: /\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g },
  { kind: "link", test: /https?:\/\/[^\s<>]*[^\s<>.,:;!?'")\]]/g },
  { kind: "bold", test: /\*\*(?=\S)([^\n]+?)(?<=\S)\*\*(?!\*)/g },
  { kind: "strike", test: /~~(?=\S)([^\n]+?)(?<=\S)~~/g },
  { kind: "italic", test: /(?<![*\p{L}\p{N}])\*(?=[^\s*])([^*\n]+?)(?<=\S)\*(?![*\p{L}\p{N}])/gu },
  { kind: "italic", test: /(?<![_\p{L}\p{N}])_(?=[^\s_])([^_\n]+?)(?<=\S)_(?![_\p{L}\p{N}])/gu },
];

export function readInline(text: string, inside = false): Inline[] {
  const found: Inline[] = [];
  let at = 0;
  const all = inside ? patterns : [...patterns, { kind: "tag" as const, test: hashtag }];
  // Where each kind comes next. A kind that has no more of them is not looked for again.
  const next = new Map<RegExp, RegExpExecArray | null>();
  const look = (test: RegExp): RegExpExecArray | null => {
    const known = next.get(test);
    if (known === null || (known && known.index >= at)) return known;
    test.lastIndex = at;
    let match = test.exec(text);
    while (match && test === hashtag && !isTagName(match[1] ?? "")) match = test.exec(text);
    next.set(test, match);
    return match;
  };
  for (;;) {
    let first: { kind: Inline["kind"]; match: RegExpExecArray } | null = null;
    for (const { kind, test } of all) {
      const match = look(test);
      if (match && (!first || match.index < first.match.index)) first = { kind, match };
    }
    if (!first) break;
    const { kind, match } = first;
    const [whole, one = whole, two] = match;
    if (match.index > at) found.push({ kind: "text", text: text.slice(at, match.index) });
    if (kind === "item") found.push({ kind, target: { kind: one as LinkKind, id: two ?? "", label: match[3] ?? "" } });
    else if (kind === "code") found.push({ kind, text: one });
    else if (kind === "tag") found.push({ kind, name: one });
    else if (kind === "link") found.push({ kind, text: one, url: two ?? whole });
    else if (kind !== "text") found.push({ kind, inside: readInline(one, true) });
    at = match.index + whole.length;
  }
  if (at < text.length) found.push({ kind: "text", text: text.slice(at) });
  return found;
}

const item = /^(\s*)([-*+]|\d{1,4}[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;

export function readBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.split("\n");
  let plain: string[] = [];
  const finish = () => {
    const words = plain.join("\n").trim();
    plain = [];
    if (words) blocks.push({ kind: "text", inside: readInline(words) });
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.trimStart().startsWith("```")) {
      finish();
      const end = lines.findIndex((other, n) => n > i && other.trimStart().startsWith("```"));
      const last = end < 0 ? lines.length : end;
      blocks.push({ kind: "code", text: lines.slice(i + 1, last).join("\n") });
      i = last;
      continue;
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    const quote = /^>\s?(.*)$/.exec(line);
    const entry = item.exec(line);
    if (line.trim() === "") finish();
    else if (heading) {
      finish();
      blocks.push({ kind: "heading", inside: readInline(heading[1] ?? "") });
    } else if (quote) {
      finish();
      const before = blocks.at(-1);
      const words = readInline(quote[1] ?? "");
      if (before?.kind === "quote" && lines[i - 1]?.startsWith(">")) before.inside.push({ kind: "text", text: "\n" }, ...words);
      else blocks.push({ kind: "quote", inside: words });
    } else if (entry) {
      finish();
      const [, space = "", mark = "", box, words = ""] = entry;
      const row = { mark: /\d/.test(mark) ? mark : "•", done: box === undefined ? null : box !== " ", depth: Math.min(4, Math.floor(space.length / 2)), inside: readInline(words) };
      const before = blocks.at(-1);
      if (before?.kind === "list") before.items.push(row);
      else blocks.push({ kind: "list", items: [row] });
    } else plain.push(line);
  }
  finish();
  return blocks;
}

const words = (inside: Inline[], tags: boolean): string =>
  inside.map((part) => ("inside" in part ? words(part.inside, tags) : part.kind === "item" ? part.target.label : part.kind === "tag" ? (tags ? `#${part.name}` : "") : part.text)).join("");

/** One line of a text without the signs that only say how it looks. */
export const plainLine = (line: string, tags = true) =>
  words(readInline(line.replace(/^\s*(?:#{1,6}\s+|>\s?|(?:[-*+]|\d{1,4}[.)])\s+(?:\[[ xX]\]\s+)?)/, "")), tags).replace(/\s+/g, " ").trim();
