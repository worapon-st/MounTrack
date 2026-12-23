import { expect, test } from "vitest";
import { taskFrom } from "./note-task";

test("the first line of a note is the title and the rest the description", () => {
  expect(taskFrom("- [ ] **ซื้อ SSD** #home\n\nThe small one, see #Home and #shop\n- 2 TB")).toEqual({
    title: "ซื้อ SSD",
    description: "The small one, see #Home and #shop\n- 2 TB",
    edits: [
      { set: "addTag", to: "Home" },
      { set: "addTag", to: "shop" },
    ],
  });
  expect(taskFrom("#idea").title).toBe("#idea");
});

test("a very long line keeps all its words below a short title", () => {
  const body = "word ".repeat(60).trim();
  const { title, description } = taskFrom(body);
  expect(title.length).toBeLessThan(102);
  expect(title.endsWith("word…")).toBe(true);
  expect(description).toBe(body);
});
