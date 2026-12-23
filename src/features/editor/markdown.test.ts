// @vitest-environment jsdom
import { defaultValueCtx, Editor, editorViewCtx, rootCtx, serializerCtx } from "@milkdown/kit/core";
import { describe, expect, it } from "vitest";
import { cleanLabel, tidyLinks } from "@/lib/links";
import { withMarkdown } from "./markdown";

/** Loads a text into the editor and saves it again. */
async function roundTrip(markdown: string): Promise<string> {
  const editor = await withMarkdown(
    Editor.make().config((ctx) => {
      ctx.set(rootCtx, document.createElement("div"));
      ctx.set(defaultValueCtx, tidyLinks(markdown));
    }),
  ).create();
  const saved = editor.action((ctx) => ctx.get(serializerCtx)(ctx.get(editorViewCtx).state.doc));
  await editor.destroy();
  return saved.trimEnd();
}

const fence = "```";

/** Comes back letter for letter. */
const same: Record<string, string> = {
  headings: "# One\n\n## Two\n\n### Three\n\n#### Four",
  marks: "Plain **bold**, *italic*, ***both***, ~~gone~~ and `code`.",
  "Thai with marks inside a word": "ค้นหา**ภาษาไทย**ได้ด้วย น้ำ ไม้เอก\n\nคำว่า*สำคัญ*มาก",
  "lists in lists": "- one\n- two\n  - nested\n    - deeper\n- three",
  "stars for points": "* one\n* two",
  "numbered lists": "1. one\n2. two\n   1. inner\n   2. inner two\n3. three",
  "a list that starts at five": "5. five\n6. six",
  "to-do lists": "- [ ] open\n- [x] done\n  - [ ] nested",
  "two paragraphs in one point": "- first\n\n  second\n- next",
  "code in a point": `- item\n\n  ${fence}js\n  let a = 1;\n  ${fence}`,
  quotes: "> quoted\n>\n> - point",
  "code with signs in it": `${fence}sql\nCREATE TABLE link (\n  a TEXT, -- <b>&amp; [[not|a link]]\n\n  b TEXT\n);\n${fence}`,
  "a fence in a fence": `\`\`\`\`md\n${fence}js\n1\n${fence}\n\`\`\`\``,
  "a divider": "above\n\n---\n\nbelow",
  images: "![alt](https://example.com/a.png)",
  html: "text <kbd>Ctrl</kbd> more\n\n<details><summary>Sum</summary>\n\nInside\n\n</details>",
  comments: "before\n\n<!-- a comment -->\n\nafter",
  footnotes: "Text[^1]\n\n[^1]: The note",
  "lines kept apart": "line one\nline two",
  emoji: "ok ✅ 👩‍👩‍👧",
  links: "Belongs to [[task:0190-ab|เขียน migrations]] and [[doc:0190-cd|Data model]].",
  "a link alone": "[[doc:0190-cd|Data model]]",
  "links in lists and bold text": "- [ ] **See [[task:0190-ab|Write it]]**",
  "the tasks of a list": "before\n\n![[list:0190-aa|ProjTracker]]\n\nafter",
};

/** Written another way, with the same meaning. The second save changes nothing more. */
const rewritten: Record<string, [from: string, to: string]> = {
  tables: [
    "|Name|Size|\n|-|-:|\n|**a**|1|\n|b \\| c|2|",
    "| Name   | Size |\n| ------ | ---: |\n| **a**  |    1 |\n| b \\| c |    2 |",
  ],
  "links in tables": [
    "| Task |\n| - |\n| [[task:0190-ab\\|Write it]] |",
    "| Task                       |\n| -------------------------- |\n| [[task:0190-ab\\|Write it]] |",
  ],
  "a label with signs": ["Odd [[doc:0190-cd|A * star _ and `tick` www.a.com]] end", "Odd [[doc:0190-cd|A star and tick www a.com]] end"],
  "a hard break": ["line one  \nline two", "line one\\\nline two"],
};

describe("a doc that is loaded and saved again", () => {
  it.each(Object.entries(same))("keeps %s", async (_, markdown) => {
    expect(await roundTrip(markdown)).toBe(markdown);
  });

  it.each(Object.entries(rewritten))("keeps the meaning of %s", async (_, [from, to]) => {
    expect(await roundTrip(from)).toBe(to);
    expect(await roundTrip(to)).toBe(to);
  });

  it("keeps everything in one long doc", async () => {
    const all = [...Object.values(same).filter((text) => !text.includes("[^1]")), ...Object.values(rewritten).map(([, to]) => to)];
    const doc = all.join("\n\nA line between.\n\n");
    expect(await roundTrip(doc)).toBe(doc);
  });

  it("keeps signs that mean nothing as they read", async () => {
    const text = "1\\. no list, \\*no italics\\*, a_b_c, 2 \\* 3, a < b, a & b, \\[x], C:\\dir, 50% #tag";
    const saved = await roundTrip(text);
    expect(await roundTrip(saved)).toBe(saved);
    expect(saved.replaceAll("\\", "")).toBe(text.replaceAll("\\", ""));
  });
});

describe("a link label", () => {
  it("is only words", () => {
    expect(cleanLabel(" a [b] | `c` **d** <e> https://x.y \\ ")).toBe("a b c d e https //x.y");
    expect(cleanLabel("แผน: ปี 2027 (ร่าง)")).toBe("แผน ปี 2027 (ร่าง)");
  });
});
