/**
 * Says how well a title fits what was typed, from 0 (hide it) to 1. Every word
 * must appear somewhere. Titles that start with the text come first. Works for
 * Thai, which has no spaces between words.
 */
export function ranker(query: string): (title: string) => number {
  const text = query.trim().toLocaleLowerCase();
  const words = text.split(/\s+/);
  return (title) => {
    const name = title.toLocaleLowerCase();
    if (!words.every((word) => name.includes(word))) return 0;
    if (name === text) return 1;
    if (name.startsWith(text)) return 0.9;
    return name.includes(` ${text}`) ? 0.8 : 0.5;
  };
}

export interface Found<T> {
  item: T;
  score: number;
}

/** The items that fit best, at most `limit`. Equal ones keep their order. */
export function best<T>(items: Iterable<T>, score: (item: T) => number, limit: number): Found<T>[] {
  const found: Found<T>[] = [];
  for (const item of items) {
    const value = score(item);
    if (value > 0) found.push({ item, score: value });
  }
  return found.sort((a, b) => b.score - a.score).slice(0, limit);
}
