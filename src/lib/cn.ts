import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
  extend: { theme: { text: ["doc", "task", "page", "section", "body", "ui", "meta"], shadow: ["float"] } },
});

export function cn(...classes: ClassValue[]) {
  return merge(clsx(classes));
}
