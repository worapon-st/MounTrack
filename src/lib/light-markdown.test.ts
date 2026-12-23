import { expect, test } from "vitest";
import { plainLine, readBlocks, readInline } from "./light-markdown";

const text = (words: string) => ({ kind: "text", text: words });

test("reads words, addresses and tags in one line", () => {
  expect(readInline("ซื้อ **SSD *2 TB*** at https://example.com/a_b_c. #บ้าน `#x` ~~no~~ [here](https://x.y)")).toEqual([
    text("ซื้อ "),
    { kind: "bold", inside: [text("SSD "), { kind: "italic", inside: [text("2 TB")] }] },
    text(" at "),
    { kind: "link", text: "https://example.com/a_b_c", url: "https://example.com/a_b_c" },
    text(". "),
    { kind: "tag", name: "บ้าน" },
    text(" "),
    { kind: "code", text: "#x" },
    text(" "),
    { kind: "strike", inside: [text("no")] },
    text(" "),
    { kind: "link", text: "here", url: "https://x.y" },
  ]);
});

test("leaves everything else as it was typed", () => {
  for (const plain of ["2 * 3 * 4", "snake_case_name", "a ** b", "#12", "[x](javascript:alert(1))", "<b>no</b>"]) {
    expect(readInline(plain), plain).toEqual([text(plain)]);
  }
});

test("reads lists, code, quotes and headings", () => {
  expect(readBlocks("# Trip\nPack:\n- [x] Socks\n  - thick\n1. Go\n\n> One\n> Two\n```sql\nSELECT *;\n```\nend\nof it")).toEqual([
    { kind: "heading", inside: [text("Trip")] },
    { kind: "text", inside: [text("Pack:")] },
    {
      kind: "list",
      items: [
        { mark: "•", done: true, depth: 0, inside: [text("Socks")] },
        { mark: "•", done: null, depth: 1, inside: [text("thick")] },
        { mark: "1.", done: null, depth: 0, inside: [text("Go")] },
      ],
    },
    { kind: "quote", inside: [text("One"), text("\n"), text("Two")] },
    { kind: "code", text: "SELECT *;" },
    { kind: "text", inside: [text("end\nof it")] },
  ]);
  expect(readBlocks("```\nnever closed")).toEqual([{ kind: "code", text: "never closed" }]);
});

test("a line without its signs", () => {
  expect(plainLine("- [ ] **Call** the `shop` #home")).toBe("Call the shop #home");
  expect(plainLine("- [ ] **Call** the `shop` #home", false)).toBe("Call the shop");
});

test("a long text without an end is read at once", () => {
  const start = performance.now();
  readBlocks("* _ ` ~~ [ ** ".repeat(1500));
  expect(performance.now() - start).toBeLessThan(400);
});
