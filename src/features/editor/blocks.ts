import type { Ctx } from "@milkdown/kit/ctx";
import { commandsCtx, editorViewCtx } from "@milkdown/kit/core";
import {
  createCodeBlockCommand,
  insertHrCommand,
  turnIntoTextCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from "@milkdown/kit/preset/commonmark";
import { insertTableCommand } from "@milkdown/kit/preset/gfm";
import {
  Code,
  Heading1,
  Heading2,
  Heading3,
  Link,
  List,
  ListChecks,
  ListOrdered,
  ListTodo,
  Minus,
  Pilcrow,
  Quote,
  Table,
  Waypoints,
  type LucideIcon,
} from "lucide-react";

/** Asks for one thing more before it can be put in. */
export type Asks = "address" | "list";

export interface Block {
  id: string;
  name: string;
  /** Other words that find it. */
  also: string;
  icon: LucideIcon;
  insert?: (ctx: Ctx) => void;
  asks?: Asks;
}

type AnyCommand = { key: Parameters<ReturnType<typeof commands>["call"]>[0] };

/** A command gets its key when an editor is made, so it is looked up late. */
const call =
  (command: AnyCommand, payload?: unknown) =>
  (ctx: Ctx) =>
    void commands(ctx).call(command.key, payload);
const commands = (ctx: Ctx) => ctx.get(commandsCtx);

function toDoList(ctx: Ctx) {
  commands(ctx).call(wrapInBulletListCommand.key);
  const view = ctx.get(editorViewCtx);
  const { $from } = view.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name !== "list_item") continue;
    view.dispatch(view.state.tr.setNodeMarkup($from.before(depth), undefined, { ...node.attrs, checked: false }));
    return;
  }
}

/** Leaves the cursor after `[[`, which opens the menu of tasks and docs. */
function startLink(ctx: Ctx) {
  const view = ctx.get(editorViewCtx);
  view.dispatch(view.state.tr.insertText("[["));
}

/** The `/` menu. */
export const blocks: Block[] = [
  { id: "text", name: "Text", also: "paragraph plain", icon: Pilcrow, insert: call(turnIntoTextCommand) },
  { id: "h1", name: "Heading 1", also: "title large", icon: Heading1, insert: call(wrapInHeadingCommand, 1) },
  { id: "h2", name: "Heading 2", also: "title medium", icon: Heading2, insert: call(wrapInHeadingCommand, 2) },
  { id: "h3", name: "Heading 3", also: "title small", icon: Heading3, insert: call(wrapInHeadingCommand, 3) },
  { id: "bullets", name: "Bulleted list", also: "points ul", icon: List, insert: call(wrapInBulletListCommand) },
  { id: "numbers", name: "Numbered list", also: "ordered ol", icon: ListOrdered, insert: call(wrapInOrderedListCommand) },
  { id: "to-do", name: "To-do list", also: "checkbox todo steps", icon: ListTodo, insert: toDoList },
  { id: "quote", name: "Quote", also: "citation", icon: Quote, insert: call(wrapInBlockquoteCommand) },
  { id: "code", name: "Code", also: "snippet pre", icon: Code, insert: call(createCodeBlockCommand) },
  { id: "table", name: "Table", also: "grid rows columns", icon: Table, insert: call(insertTableCommand, { row: 3, col: 3 }) },
  { id: "divider", name: "Divider", also: "line rule hr", icon: Minus, insert: call(insertHrCommand) },
  { id: "item", name: "Link to a task or doc", also: "[[ mention page", icon: Waypoints, insert: startLink },
  { id: "link", name: "Web link", also: "url address link", icon: Link, asks: "address" },
  { id: "tasks", name: "Tasks of a list", also: "embed task list", icon: ListChecks, asks: "list" },
];
