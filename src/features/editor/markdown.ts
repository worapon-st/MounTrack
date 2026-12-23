import { remarkStringifyOptionsCtx, type Editor } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { itemLink, linkHandlers, linkSyntax, taskList } from "./link-nodes";

/** Everything that decides how a text is read and written. The editor and its test share it. */
export const withMarkdown = (editor: Editor): Editor =>
  editor
    .config((ctx: Ctx) =>
      ctx.update(remarkStringifyOptionsCtx, (options) => ({
        ...options,
        bullet: "-" as const,
        rule: "-" as const,
        handlers: { ...options.handlers, ...linkHandlers } as typeof options.handlers,
      })),
    )
    .use(commonmark)
    .use(gfm)
    .use(linkSyntax)
    .use(itemLink)
    .use(taskList);
