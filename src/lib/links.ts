/** `[[task:ID|label]]` in a text. The ID is what counts. The label is only for a reader without the app. */
export type LinkKind = "task" | "doc" | "list";
export interface LinkTarget {
  kind: LinkKind;
  id: string;
  label: string;
}

/** In a table the bar has a backslash before it. */
const link = /(!?)\[\[(task|doc|list):([A-Za-z0-9-]+)\\?\|([^\n]*?)\]\]/g;

/** A label without anything that Markdown would read as more than words. */
export const cleanLabel = (label: string) =>
  label
    .replace(/[^\p{L}\p{M}\p{N}\p{So} .,()'"!?/%+-]/gu, " ")
    .replace(/\bwww\./gi, "www ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200)
    .trim();

export const writeLink = ({ kind, id, label }: LinkTarget, bar = "|") => `[[${kind}:${id}${bar}${cleanLabel(label)}]]`;

/** Makes every label plain, so a link is never read as something else. */
export const tidyLinks = (markdown: string) =>
  markdown.replace(link, (whole, embed: string, kind: LinkKind, id: string, label: string) =>
    cleanLabel(label) === label ? whole : embed + writeLink({ kind, id, label }, whole.includes("\\|") ? "\\|" : "|"),
  );

export type Piece = { text: string } | { target: LinkTarget; embed: boolean };

/** A text cut at its links. */
export function cutLinks(text: string): Piece[] {
  const pieces: Piece[] = [];
  let at = 0;
  for (const match of text.matchAll(link)) {
    const [whole, embed, kind, id = "", label = ""] = match;
    if (match.index > at) pieces.push({ text: text.slice(at, match.index) });
    pieces.push({ target: { kind: kind as LinkKind, id, label }, embed: embed === "!" });
    at = match.index + whole.length;
  }
  if (at < text.length) pieces.push({ text: text.slice(at) });
  return pieces;
}
