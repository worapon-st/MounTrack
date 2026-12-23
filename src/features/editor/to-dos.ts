import { $prose, $view } from "@milkdown/kit/utils";
import { extendListItemSchemaForTask } from "@milkdown/kit/preset/gfm";
import { Plugin } from "@milkdown/kit/prose/state";

/** A to-do in a text has a box to tick. */
export const toDoView = $view(extendListItemSchemaForTask.node, () => (node, editor, position) => {
  const dom = document.createElement("li");
  const contentDOM = document.createElement("div");
  const box = document.createElement("button");
  box.type = "button";
  box.contentEditable = "false";
  box.className = "to-do-box";
  box.setAttribute("role", "checkbox");
  // The focus stays in the text.
  box.addEventListener("mousedown", (event) => event.preventDefault());
  box.addEventListener("click", () => {
    const at = position();
    const now = at === undefined ? null : editor.state.doc.nodeAt(at);
    if (at === undefined || !now) return;
    editor.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...now.attrs, checked: !now.attrs["checked"] }));
  });

  const show = (now: typeof node) => {
    const checked = now.attrs["checked"] as boolean | null;
    if (checked === null) {
      box.remove();
      delete dom.dataset["checked"];
      return;
    }
    if (!box.isConnected) dom.prepend(box);
    dom.dataset["checked"] = String(checked);
    box.setAttribute("aria-checked", String(checked));
    box.setAttribute("aria-label", now.firstChild?.textContent.trim() || "To-do");
  };
  dom.append(contentDOM);
  show(node);
  return {
    dom,
    contentDOM,
    update: (next) => {
      if (next.type !== node.type) return false;
      show(next);
      return true;
    },
    stopEvent: (event) => event.target === box,
    ignoreMutation: (mutation) => mutation.type !== "selection" && !contentDOM.contains(mutation.target),
  };
});

/** Enter after a finished to-do begins one that is not. */
export const nextToDo = $prose(
  () =>
    new Plugin({
      props: {
        handleKeyDown: (view, event) => {
          if (event.key !== "Enter" || event.shiftKey || event.ctrlKey) return false;
          const count = view.state.doc.nodeSize;
          // After the list keys have made the new item.
          queueMicrotask(() => {
            const { $from } = view.state.selection;
            const item = $from.depth >= 2 ? $from.node(-1) : null;
            if (view.state.doc.nodeSize <= count || !item?.attrs["checked"] || item.textContent !== "") return;
            view.dispatch(view.state.tr.setNodeMarkup($from.before(-1), undefined, { ...item.attrs, checked: false }));
          });
          return false;
        },
      },
    }),
);
