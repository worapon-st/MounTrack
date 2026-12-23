import { $nodeSchema, $remark } from "@milkdown/kit/utils";
import { cutLinks, writeLink, type LinkTarget } from "@/lib/links";

/** The part of a Markdown tree this needs to know. */
interface Tree {
  type: string;
  value?: string;
  children?: Tree[];
  target?: LinkTarget;
}

/** Turns links inside text into nodes of their own, and a line that is only a list into its tasks. */
export const linkSyntax = $remark("itemLinks", () => () => (tree) => replaceIn(tree as Tree));

function replaceIn(parent: Tree) {
  parent.children = parent.children?.flatMap((node): Tree[] => {
    const [only, ...more] = node.children ?? [];
    if (node.type === "paragraph" && more.length === 0 && only?.type === "text") {
      const [piece, ...rest] = cutLinks(only.value?.trim() ?? "");
      if (piece && "target" in piece && piece.embed && piece.target.kind === "list" && rest.length === 0) {
        return [{ type: "taskList", target: piece.target }];
      }
    }
    if (node.type === "text") {
      return cutLinks(node.value ?? "").flatMap((piece): Tree[] => {
        if ("text" in piece) return [{ type: "text", value: piece.text }];
        const { target, embed } = piece;
        return [...(embed ? [{ type: "text", value: "!" }] : []), { type: "itemLink", target }];
      });
    }
    replaceIn(node);
    return [node];
  });
}

/** How the two are written back. */
export const linkHandlers = {
  itemLink: ({ target }: Tree, _parent: unknown, state: { stack: string[] }) =>
    target ? writeLink(target, state.stack.includes("tableCell") ? "\\|" : "|") : "",
  taskList: ({ target }: Tree) => (target ? `!${writeLink(target)}` : ""),
};

const attrs = {
  kind: { default: "doc", validate: "string" },
  id: { default: "", validate: "string" },
  label: { default: "", validate: "string" },
};
const read = (dom: HTMLElement) => ({ kind: dom.dataset["kind"], id: dom.dataset["id"], label: dom.dataset["label"] });
const write = ({ kind, id, label }: Record<string, string>) => ({ "data-kind": kind, "data-id": id, "data-label": label });

export const itemLink = $nodeSchema("item_link", () => ({
  group: "inline",
  inline: true,
  atom: true,
  attrs,
  leafText: (node) => node.attrs["label"] as string,
  parseDOM: [{ tag: "span[data-item-link]", getAttrs: read }],
  toDOM: (node) => ["span", { "data-item-link": "", ...write(node.attrs) }, node.attrs["label"] as string],
  parseMarkdown: {
    match: ({ type }) => type === "itemLink",
    runner: (state, node, type) => void state.addNode(type, { ...(node["target"] as LinkTarget) }),
  },
  toMarkdown: {
    match: (node) => node.type.name === "item_link",
    runner: (state, node) => void state.addNode("itemLink", undefined, undefined, { target: { ...node.attrs } }),
  },
}));

/** The tasks of a list, inside a doc. */
export const taskList = $nodeSchema("task_list", () => ({
  group: "block",
  atom: true,
  attrs,
  parseDOM: [{ tag: "div[data-task-list]", getAttrs: read }],
  toDOM: (node) => ["div", { "data-task-list": "", ...write(node.attrs) }],
  parseMarkdown: {
    match: ({ type }) => type === "taskList",
    runner: (state, node, type) => void state.addNode(type, { ...(node["target"] as LinkTarget) }),
  },
  toMarkdown: {
    match: (node) => node.type.name === "task_list",
    runner: (state, node) => void state.addNode("taskList", undefined, undefined, { target: { ...node.attrs } }),
  },
}));
