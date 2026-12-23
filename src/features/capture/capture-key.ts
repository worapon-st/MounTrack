/** Keys as they are saved, such as `Ctrl+Alt+KeyN`. They name the physical key, so they work on a Thai layout too. */

const caps: Record<string, string> = {
  Super: "Win", Space: "Space", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";",
  Quote: "'", Comma: ",", Period: ".", Slash: "/", Backquote: "`", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
};

/** What the key caps say. */
export const keyCaps = (key: string): string[] =>
  key === "" ? [] : key.split("+").map((part) => caps[part] ?? part.replace(/^(Key|Digit)/, ""));

const isHeldKey = (code: string) => /^(Control|Alt|Shift|Meta)(Left|Right)$/.test(code);

type Pressed = Pick<KeyboardEvent, "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">;

/** The keys that are held, and `done` once there is one more key with them. */
export function readKeys({ code, ctrlKey, altKey, shiftKey, metaKey }: Pressed): { key: string; done: boolean } {
  const held = [ctrlKey && "Ctrl", altKey && "Alt", shiftKey && "Shift", metaKey && "Super"].filter((key) => typeof key === "string");
  const done = code !== "" && !isHeldKey(code);
  return { key: [...held, ...(done ? [code] : [])].join("+"), done };
}
