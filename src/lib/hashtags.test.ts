import { expect, test } from "vitest";
import { hashtagsIn, renameHashtag } from "./hashtags";

// The same cases as in hashtags.rs, so the two rules stay one rule.
test("finds tags in Thai and English and nothing else", () => {
  const text =
    "#home ซื้อ #ของใช้ในบ้าน, (#to-do) a#b #12 #1st # Heading\n## Two\n`#code` https://x.y/#z #ก่อน.\n```\n#include\n```\n#last";
  expect(hashtagsIn(text)).toEqual(["home", "ของใช้ในบ้าน", "to-do", "1st", "ก่อน", "last"]);
  expect(hashtagsIn(`#${"a".repeat(51)}`)).toEqual([]);
});

test("a new name replaces only that tag", () => {
  expect(renameHashtag("#Home and #home-work home #home", "home", "บ้าน")).toBe("#บ้าน and #home-work home #บ้าน");
  expect(renameHashtag("#home", "home", "v1.2")).toBe("#home");
});
