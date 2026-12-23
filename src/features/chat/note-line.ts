import { plainLine } from "@/lib/light-markdown";

/** How a note is called where there is room for one line. */
export const noteLine = (body: string) => plainLine(body.trim().split("\n")[0] ?? "") || body.trim();
