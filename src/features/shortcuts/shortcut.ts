/** A shortcut names the physical key, so it works on a Thai layout too. */
export interface Shortcut {
  code: string;
  /** What the key cap says. "?" already means Shift was held. */
  label: string;
  mod?: boolean;
  shift?: boolean;
  /** Also works in a text field, because it is no part of writing. */
  whileTyping?: boolean;
}

const isMac = typeof navigator !== "undefined" && navigator.userAgent.includes("Mac");

export function keyLabels({ mod, shift, label }: Shortcut): string[] {
  return [mod && (isMac ? "⌘" : "Ctrl"), shift && label !== "?" && "Shift", label].filter((key) => typeof key === "string");
}

/** AltGr arrives as Ctrl+Alt on many layouts, so Alt never matches. */
export function matches(event: KeyboardEvent, shortcut: Shortcut): boolean {
  return (
    event.code === shortcut.code &&
    (event.ctrlKey || event.metaKey) === Boolean(shortcut.mod) &&
    event.shiftKey === Boolean(shortcut.shift) &&
    !event.altKey
  );
}

/** Part of typing a word with an input method, not a command. */
export function isComposing(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches("input:not([type=checkbox]), textarea, select"))
  );
}

/** A focused button or tab uses these itself, so they are not a command there. A task row is neither. */
export function usesKeyItself(event: KeyboardEvent): boolean {
  const { target, code } = event;
  if (event.defaultPrevented) return true;
  if (code !== "Enter" && code !== "NumpadEnter" && code !== "Space") return false;
  return target instanceof HTMLElement && target.closest("button, a, [role=checkbox], [role=tab]") !== null;
}
