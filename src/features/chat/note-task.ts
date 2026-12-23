import type { TaskEdit } from "@/api";
import { hashtagsIn } from "@/lib/hashtags";
import { plainLine } from "@/lib/light-markdown";

const LONG_TITLE = 200;

/** What a note says as a task: its first line is the title, and the rest is the description. */
export function taskFrom(body: string): { title: string; description: string; edits: TaskEdit[] } {
  const [first = "", ...rest] = body.trim().split("\n");
  const title = plainLine(first, false) || plainLine(first);
  const tags = [...new Map(hashtagsIn(body).map((name) => [name.toLowerCase(), name])).values()];
  const edits = tags.map((name): TaskEdit => ({ set: "addTag", to: name }));
  if (title.length <= LONG_TITLE) return { title, description: rest.join("\n").trim(), edits };
  // Too much for a title, so the whole text goes below a shorter one.
  const cut = title.slice(0, 100);
  const space = cut.lastIndexOf(" ");
  return { title: `${cut.slice(0, space > 40 ? space : 100)}…`, description: body.trim(), edits };
}

/** How a note is called where there is room for one line. */
export const noteLine = (body: string) => plainLine(body.trim().split("\n")[0] ?? "") || body.trim();
