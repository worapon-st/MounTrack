import { imageSchema } from "@milkdown/kit/preset/commonmark";
import { $view } from "@milkdown/kit/utils";

/** A picture from the web would need the internet, and tell its server that I look. Its address is shown instead. */
export const pictureView = $view(imageSchema.node, () => (node) => {
  const dom = document.createElement("span");
  dom.className = "picture";
  const { alt, src } = node.attrs as { alt: string; src: string };
  dom.textContent = `Picture: ${alt || src}`;
  dom.title = src;
  return { dom };
});
