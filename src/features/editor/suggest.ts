import { Plugin, type EditorState } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";

/** What is being typed after `/` or `[[`, and where it stands. */
export interface Suggestion {
  kind: "block" | "link";
  query: string;
  from: number;
  to: number;
}

const patterns = [
  ["link", /\[\[([^[\]\n]{0,80})$/],
  // Not in the middle of a word, so and/or and a path stay as they are.
  ["block", /(?:^|\s)\/([\p{L}\p{M}\p{N}-]{0,20})$/u],
] as const;

export function suggestionAt({ selection, doc }: EditorState): Suggestion | null {
  const { $from, empty, from } = selection;
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  const before = doc.textBetween($from.start(), from, undefined, "\ufffc");
  for (const [kind, pattern] of patterns) {
    const query = pattern.exec(before)?.[1];
    if (query !== undefined) return { kind, query, from: from - query.length - (kind === "link" ? 2 : 1), to: from };
  }
  return null;
}

export interface SuggestHandlers {
  onChange: (suggestion: Suggestion | null) => void;
  /** Answers whether the open menu used the key. */
  onKeyDown: (event: KeyboardEvent) => boolean;
}

/** Opens a menu while one of the two is typed. Escape closes it until the next one. */
export function suggestPlugin(handlers: SuggestHandlers) {
  let open: Suggestion | null = null;
  let dismissed: number | null = null;
  const show = (next: Suggestion | null) => {
    if (!next && !open) return;
    open = next;
    handlers.onChange(next);
  };
  return new Plugin({
    view: () => ({
      update: (view: EditorView, before: EditorState) => {
        if (view.composing) return;
        const typed = !before.doc.eq(view.state.doc);
        if (!typed && !open) return;
        const found = view.hasFocus() ? suggestionAt(view.state) : null;
        if (!found) dismissed = null;
        show(found && found.from !== dismissed ? found : null);
      },
      destroy: () => show(null),
    }),
    props: {
      handleKeyDown: (_, event) => {
        if (!open || event.isComposing) return false;
        if (event.key === "Escape") {
          dismissed = open.from;
          show(null);
          event.preventDefault();
          return true;
        }
        return handlers.onKeyDown(event);
      },
      handleDOMEvents: {
        blur: () => {
          show(null);
          return false;
        },
      },
    },
  });
}
