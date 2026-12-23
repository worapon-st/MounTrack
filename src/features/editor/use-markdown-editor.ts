import { defaultValueCtx, Editor, editorViewCtx, editorViewOptionsCtx, rootCtx, serializerCtx } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { cursor } from "@milkdown/kit/plugin/cursor";
import { history } from "@milkdown/kit/plugin/history";
import { Plugin } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $prose, $view, replaceAll } from "@milkdown/kit/utils";
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { tidyLinks } from "@/lib/links";
import { itemLink, taskList } from "./link-nodes";
import { withMarkdown } from "./markdown";
import { pictureView } from "./pictures";
import { placeholderPlugin } from "./placeholder";
import { createSlots, type Slots } from "./slots";
import { suggestPlugin, type Suggestion } from "./suggest";
import { nextToDo, toDoView } from "./to-dos";

export interface WritingOptions {
  label: string;
  placeholder: string;
  /** The saved text. */
  value: string;
  /** Answers with the reason when the text is refused. */
  onSave: (markdown: string) => Promise<string | undefined>;
  /** Only to look at. */
  readOnly?: boolean;
  /** Saves after this many milliseconds without typing, and on leaving. */
  idle: number;
  /** There is something to save, or not any more. */
  onUnsaved?: (unsaved: boolean) => void;
  onSuggest: (suggestion: Suggestion | null) => void;
  onSuggestKey: (event: KeyboardEvent) => boolean;
  /** The selection or the text changed. */
  onMove: (view: EditorView) => void;
}

export interface Writing {
  host: RefObject<HTMLDivElement | null>;
  slots: Slots;
  /** Does something with the editor once it is there. */
  act: (work: (ctx: Ctx, view: EditorView) => void) => void;
}

/**
 * A Markdown editor inside `host`. It saves what is typed, and takes a new
 * saved text only while nothing of mine waits to be saved.
 */
export function useMarkdownEditor(options: WritingOptions): Writing {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor | null>(null);
  const [slots] = useState(createSlots);
  /** `known` is the text both sides agree on, or that is on its way. */
  const state = useRef({ known: options.value, changed: false, sending: 0, refused: false });
  const { value, idle } = options;

  const save = useEffectEvent(async (view: EditorView, ctx: Ctx) => {
    const now = state.current;
    if (!now.changed && !now.refused) return;
    now.changed = false;
    const text = ctx.get(serializerCtx)(view.state.doc).trimEnd();
    if (text === now.known && !now.refused) {
      options.onUnsaved?.(false);
      return;
    }
    now.known = text;
    now.sending += 1;
    const reason = await options.onSave(text);
    now.sending -= 1;
    now.refused = reason !== undefined;
    if (!now.changed && now.sending === 0) options.onUnsaved?.(now.refused);
  });
  const changed = useEffectEvent(() => {
    state.current.changed = true;
    options.onUnsaved?.(true);
  });
  const moved = useEffectEvent((view: EditorView) => options.onMove(view));
  const suggest = useEffectEvent((suggestion: Suggestion | null) => options.onSuggest(suggestion));
  const suggestKey = useEffectEvent((event: KeyboardEvent) => options.onSuggestKey(event));
  const first = useEffectEvent(() => ({ label: options.label, placeholder: options.placeholder, value: options.value, readOnly: options.readOnly }));

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const { label, placeholder, value: text, readOnly = false } = first();
    let gone = false;
    let timer = 0;

    const saving = $prose(
      (ctx) =>
        new Plugin({
          view: () => ({
            update: (view, before) => {
              const typed = !before.doc.eq(view.state.doc);
              if (typed && !loading) {
                changed();
                clearTimeout(timer);
                timer = window.setTimeout(() => void save(view, ctx), idle);
              }
              if (typed || !before.selection.eq(view.state.selection)) moved(view);
            },
          }),
          props: {
            handleDOMEvents: {
              blur: (view) => {
                clearTimeout(timer);
                void save(view, ctx);
                moved(view);
                return false;
              },
              focus: (view) => {
                moved(view);
                return false;
              },
            },
            handleKeyDown: (view, event) => {
              if (event.key !== "Escape" || event.isComposing) return false;
              event.preventDefault();
              view.dom.blur();
              return true;
            },
          },
        }),
    );

    const made = withMarkdown(
      Editor.make().config((ctx) => {
        ctx.set(rootCtx, root);
        ctx.set(defaultValueCtx, tidyLinks(text));
        ctx.set(editorViewOptionsCtx, {
          editable: () => !readOnly,
          attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label, class: "writing", spellcheck: "false" },
        });
      }),
    )
      .use([history, clipboard, cursor].flat())
      .use([toDoView, nextToDo, pictureView])
      .use($view(itemLink.node, () => slots.inline))
      .use($view(taskList.node, () => slots.block))
      .use($prose(() => placeholderPlugin(placeholder)))
      .use($prose(() => suggestPlugin({ onChange: suggest, onKeyDown: suggestKey })))
      .use(saving)
      .create()
      .then((ready) => {
        if (gone) void ready.destroy();
        else editor.current = ready;
      });
    return () => {
      gone = true;
      clearTimeout(timer);
      void made.then(() => {
        const ready = editor.current;
        if (!ready) return;
        editor.current = null;
        ready.action((ctx) => void save(ctx.get(editorViewCtx), ctx));
        void ready.destroy();
      });
    };
  }, [slots, idle]);

  useEffect(() => {
    const now = state.current;
    if (value === now.known || now.changed || now.sending > 0 || now.refused) return;
    now.known = value;
    loading = true;
    editor.current?.action(replaceAll(tidyLinks(value), true));
    loading = false;
  }, [value]);

  return {
    host,
    slots,
    act: (work) => editor.current?.action((ctx) => work(ctx, ctx.get(editorViewCtx))),
  };
}

/** A text that comes from outside is no typing of mine. Loading is synchronous, so one flag is enough. */
let loading = false;
