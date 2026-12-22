/**
 * How well a title fits what was typed, from 0 (hide it) to 1. Every word must
 * appear somewhere. Titles that start with the text come first. Works for Thai,
 * which has no spaces between words.
 */
export function rank(title: string, query: string): number {
  const name = title.toLocaleLowerCase();
  const text = query.trim().toLocaleLowerCase();
  if (!text.split(/\s+/).every((word) => name.includes(word))) return 0;
  if (name.startsWith(text)) return 1;
  return name.includes(` ${text}`) ? 0.8 : 0.5;
}
