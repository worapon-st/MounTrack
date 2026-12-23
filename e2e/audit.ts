import type { Page } from "@playwright/test";

/** Looks at the page the way a careful reader would and lists what is wrong. */
export function audit(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const name = (el: Element) => `<${el.tagName.toLowerCase()}> "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 40)}"`;
    const visible = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });

    if (document.documentElement.scrollWidth > innerWidth) problems.push("The page scrolls sideways.");

    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!canvas) throw new Error("No canvas.");
    type Rgba = [number, number, number, number];
    const parse = (colour: string): Rgba => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = canvas.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top: Rgba, under: Rgba): Rgba => {
      const mix = (i: 0 | 1 | 2) => top[i] * top[3] + under[i] * (1 - top[3]);
      return [mix(0), mix(1), mix(2), 1];
    };
    const luminance = ([r, g, b]: Rgba) => {
      const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * (x ?? 0) + 0.7152 * (y ?? 0) + 0.0722 * (z ?? 0);
    };
    const backdrop = (el: Element): Rgba => {
      const layers: Rgba[] = [];
      for (let at: Element | null = el; at; at = at.parentElement) {
        const slider = at.querySelector(":scope > span.absolute.inset-0");
        if (slider) layers.push(parse(getComputedStyle(slider).backgroundColor));
        layers.push(parse(getComputedStyle(at).backgroundColor));
      }
      return layers.reduceRight((under, top) => over(top, under), [255, 255, 255, 1] as Rgba);
    };

    for (const el of document.querySelectorAll("body *")) {
      if (!visible(el)) continue;
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const ownText = [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());

      if (el.matches("button, a, input, [role=checkbox], [role=tab]")) {
        const labelled = el.textContent?.trim() || el.getAttribute("aria-label") || (el as HTMLInputElement).labels?.length;
        if (!labelled) problems.push(`No name: ${el.outerHTML.slice(0, 90)}`);
        if (box.width < 18 || box.height < 18) problems.push(`Too small to hit (${box.width}x${box.height}): ${name(el)}`);
      }
      const hiddenLabel = box.width <= 1 || box.height <= 1;
      if (!ownText || hiddenLabel || el.closest(".sr-only, [aria-hidden=true], :disabled")) continue;
      // A text that ends in an ellipsis after some lines is shortened on purpose.
      if (style.webkitLineClamp === "none" && style.overflowY === "hidden" && el.scrollHeight > el.clientHeight + 1) {
        problems.push(`Cut off at the top or bottom by ${el.scrollHeight - el.clientHeight}px: ${name(el)}`);
      }
      const back = backdrop(el);
      const [a, b] = [luminance(over(parse(style.color), back)), luminance(back)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 4.5) problems.push(`Contrast ${ratio.toFixed(2)}: ${name(el)}`);
    }
    return [...new Set(problems)];
  });
}
