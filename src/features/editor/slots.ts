import type { Node } from "@milkdown/kit/prose/model";
import type { EditorView, NodeView } from "@milkdown/kit/prose/view";
import type { LinkTarget } from "@/lib/links";

/** A place inside the text that React fills. */
export interface Slot {
  key: string;
  dom: HTMLElement;
  target: LinkTarget;
  /** Points the link at something else. */
  retarget: (target: LinkTarget) => void;
}

/** The places for React in one editor. React listens to them like to any store. */
export function createSlots() {
  let slots: Slot[] = [];
  let made = 0;
  const listeners = new Set<() => void>();
  const set = (next: Slot[]) => {
    slots = next;
    listeners.forEach((notify) => notify());
  };

  const view =
    (tag: "span" | "div") =>
    (node: Node, editor: EditorView, position: () => number | undefined): NodeView => {
      const dom = document.createElement(tag);
      dom.contentEditable = "false";
      dom.className = tag === "div" ? "embed" : "";
      const key = `slot-${++made}`;
      const slot = (now: Node): Slot => ({
        key,
        dom,
        target: { ...now.attrs } as LinkTarget,
        retarget: (target) => {
          const at = position();
          if (at !== undefined) editor.dispatch(editor.state.tr.setNodeMarkup(at, undefined, target));
        },
      });
      set([...slots, slot(node)]);
      return {
        dom,
        update: (next) => {
          if (next.type !== node.type) return false;
          set(slots.map((other) => (other.key === key ? slot(next) : other)));
          return true;
        },
        // What is inside belongs to React.
        stopEvent: (event) => tag === "div" || event.type === "keydown",
        ignoreMutation: () => true,
        destroy: () => set(slots.filter((other) => other.key !== key)),
      };
    };

  return {
    inline: view("span"),
    block: view("div"),
    all: () => slots,
    subscribe: (notify: () => void) => {
      listeners.add(notify);
      return () => void listeners.delete(notify);
    },
  };
}
export type Slots = ReturnType<typeof createSlots>;
