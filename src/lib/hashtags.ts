/** `#tags` inside a text. The service has the same rule in `src-tauri/src/service/hashtags.rs`. */

/** What ends a tag. A dash and an underscore can be in one. */
const name = "[^\\s!-,./:-@[-^`{-~“”‘’…–—、。，！？฿]+";
const LONGEST = 50;

/** One tag with its sign. It starts a word, so an address with a # in it has none. */
export const hashtag = new RegExp(`(?<=^|[\\s(])#(${name})`, "gu");

/** A number alone is the number of something, as in “#12”. */
export const isTagName = (text: string) => /[^\d_-]/.test(text) && [...text].length <= LONGEST;

/** Where the name of each tag is, without the sign. Code is left alone. */
function find(text: string): { start: number; end: number }[] {
  const found: { start: number; end: number }[] = [];
  let inCode = false;
  let at = 0;
  for (const line of text.split("\n")) {
    const fence = line.trimStart().startsWith("```");
    if (!fence && !inCode) {
      for (const match of line.matchAll(hashtag)) {
        const inTicks = (line.slice(0, match.index).split("`").length - 1) % 2 === 1;
        const [whole, tag = ""] = match;
        if (!inTicks && isTagName(tag)) found.push({ start: at + match.index + 1, end: at + match.index + whole.length });
      }
    }
    if (fence) inCode = !inCode;
    at += line.length + 1;
  }
  return found;
}

/** The names of the tags in a text, without the sign. */
export const hashtagsIn = (text: string) => find(text).map(({ start, end }) => text.slice(start, end));

/** The text with another name for one tag. */
export function renameHashtag(text: string, from: string, to: string): string {
  const names = hashtagsIn(`#${to}`);
  if (names.length !== 1 || names[0] !== to) return text;
  let out = "";
  let at = 0;
  for (const { start, end } of find(text)) {
    if (text.slice(start, end).toLowerCase() !== from.toLowerCase()) continue;
    out += text.slice(at, start) + to;
    at = end;
  }
  return out + text.slice(at);
}
