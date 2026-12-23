import { editorViewCtx } from "@milkdown/kit/core";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { Plus } from "lucide-react";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { OptionList } from "@/components/ui/option-list";
import { useShell } from "@/features/shell/shell-context";
import { TargetIcon } from "@/features/tabs/targets";
import { complain, openLink } from "@/features/task/use-changes";
import type { LinkTarget } from "@/lib/links";
import type { AppError } from "@/api";
import { AddressForm } from "./address-form";
import type { Asks } from "./blocks";
import { Floating, type Spot } from "./floating";
import { FormatBar, formatAt, type Format } from "./format-bar";
import { ItemChip } from "./item-chip";
import { itemLink, taskList } from "./link-nodes";
import { choicesFor, SuggestMenu, type Choice } from "./suggest-menu";
import type { Suggestion } from "./suggest";
import { TaskListBlock } from "./task-list";
import { useMarkdownEditor, type WritingOptions } from "./use-markdown-editor";

type MarkdownEditorProps = Pick<WritingOptions, "label" | "value"> &
  Partial<Pick<WritingOptions, "placeholder" | "readOnly" | "onSave" | "idle" | "onUnsaved">> & {
  /** Shows a way to add to the end of a long text. */
  addBlock?: boolean;
  className?: string;
};

const spotAt = (view: EditorView, position: number): Spot => {
  const { left, top, bottom } = view.coordsAtPos(position);
  return { left, top, bottom };
};

const nothing = () => Promise.resolve(undefined);

/** Rich text that is stored as Markdown, for docs and descriptions. */
export function MarkdownEditor({ addBlock = false, className, ...options }: MarkdownEditorProps) {
  const { workspace, write } = useShell();
  const menuId = useId();
  const [suggestion, setSuggestion] = useState<(Suggestion & { spot: Spot }) | null>(null);
  const [active, setActive] = useState(0);
  const [format, setFormat] = useState<(Format & { spot: Spot }) | null>(null);
  const [asking, setAsking] = useState<{ for: Asks | "mark"; spot: Spot } | null>(null);
  const choices = useMemo(() => (suggestion ? choicesFor(suggestion, workspace) : []), [suggestion, workspace]);

  const { host, slots: places, act } = useMarkdownEditor({
    placeholder: "",
    idle: 1000,
    onSave: nothing,
    ...options,
    onSuggest: (found) => {
      if (!found) return setSuggestion(null);
      act((_, view) => setSuggestion({ ...found, spot: spotAt(view, found.from) }));
      if (found.query !== suggestion?.query) setActive(0);
    },
    onSuggestKey: (event) => {
      if (!suggestion || choices.length === 0) return false;
      const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (by) setActive((active + by + choices.length) % choices.length);
      else if (event.key === "Enter" || event.key === "Tab") void choose(choices[active]);
      else return false;
      event.preventDefault();
      return true;
    },
    onMove: (view) => {
      const found = view.hasFocus() ? formatAt(view.state) : null;
      setFormat(found && { ...found, spot: spotAt(view, found.kind === "table" ? view.state.selection.$from.before(1) + 1 : view.state.selection.from) });
    },
  });
  const slots = useSyncExternalStore(places.subscribe, places.all);

  async function createDoc(title: string): Promise<LinkTarget | null> {
    try {
      const { id } = await write({ kind: "createDoc", parentId: null, title, body: "" });
      return id ? { kind: "doc", id, label: title } : null;
    } catch (error) {
      complain((error as AppError).message);
      return null;
    }
  }

  async function choose(choice: Choice | undefined) {
    if (!choice || !suggestion) return;
    const { from, to, spot } = suggestion;
    setSuggestion(null);
    if ("block" in choice) {
      act((ctx, view) => {
        view.dispatch(view.state.tr.delete(from, to));
        view.focus();
        choice.block.insert?.(ctx);
      });
      if (choice.block.asks) setAsking({ for: choice.block.asks, spot });
      return;
    }
    // The typed text goes at once. A new doc takes a moment.
    act((_, view) => view.dispatch(view.state.tr.delete(from, to)));
    const target = "target" in choice ? choice.target : await createDoc(choice.newDoc);
    if (!target) return;
    act((ctx, view) => {
      const at = Math.min(from, view.state.doc.content.size);
      const { tr } = view.state;
      view.dispatch(tr.insert(at, itemLink.type(ctx).create(target)).insertText(" ", at + 1).scrollIntoView());
      view.focus();
    });
  }

  function setAddress(href: string | null) {
    act((_, view) => {
      const type = view.state.schema.marks["link"];
      if (!type) return;
      const { from, to, empty } = view.state.selection;
      const { tr } = view.state;
      if (empty && href) tr.insertText(href.replace(/^(https?:\/\/|mailto:)/i, ""), from);
      const end = empty ? tr.selection.from : to;
      tr.removeMark(from, end, type);
      if (href) tr.addMark(from, end, type.create({ href }));
      view.dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).setStoredMarks([]));
      view.focus();
    });
    setAsking(null);
  }

  /** Begins a new line at the end, with the menu open. */
  function addAtEnd() {
    act((ctx) => {
      const view = ctx.get(editorViewCtx);
      const { tr, schema, doc } = view.state;
      const last = doc.lastChild;
      const paragraph = schema.nodes["paragraph"];
      if (paragraph && !(last?.type === paragraph && last.content.size === 0)) tr.insert(doc.content.size, paragraph.create());
      view.focus();
      view.dispatch(tr.setSelection(TextSelection.atEnd(tr.doc)));
      view.dispatch(view.state.tr.insertText("/").scrollIntoView());
    });
  }

  return (
    <div className={className}>
      <div
        ref={host}
        aria-controls={suggestion ? menuId : undefined}
        onClick={(event) => {
          const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
          if (!link) return;
          event.preventDefault();
          openLink(link.getAttribute("href") ?? "");
        }}
      />
      {slots.map(({ key, dom, target, retarget }) =>
        createPortal(
          target.kind === "list" ? (
            <TaskListBlock target={target} />
          ) : (
            <ItemChip target={target} onMissing={(label) => void createDoc(label || "New doc").then((made) => made && retarget(made))} />
          ),
          dom,
          key,
        ),
      )}
      {addBlock && (
        <Button variant="ghost" className="mt-3 -ml-2.5 text-muted-foreground" onClick={addAtEnd}>
          <Plus /> Add a block, or type /
        </Button>
      )}
      {suggestion && (
        <Floating spot={suggestion.spot} prefer="below">
          <SuggestMenu
            id={menuId}
            label={suggestion.kind === "block" ? "Add a block" : "Link to"}
            choices={choices}
            active={active}
            onHover={setActive}
            onChoose={(choice) => void choose(choice)}
          />
        </Floating>
      )}
      {format && !asking && !suggestion && (
        <Floating spot={format.spot} prefer="above">
          <FormatBar
            format={format}
            act={act}
            onLink={() => setAsking({ for: "mark", spot: format.spot })}
          />
        </Floating>
      )}
      {asking && (
        <Asking spot={asking.spot} onClose={() => setAsking(null)}>
          {asking.for === "list" ? (
            <OptionList
              label="List"
              placeholder="Which list?"
              options={workspace.structure.lists.map(({ id, name }) => ({
                value: id,
                label: name,
                icon: <TargetIcon target={{ kind: "list", id }} workspace={workspace} />,
              }))}
              selected={[]}
              onSelect={(id) => {
                setAsking(null);
                act((ctx, view) => {
                  const node = taskList.type(ctx).create({ kind: "list", id, label: workspace.list.get(id)?.name ?? "" });
                  view.dispatch(view.state.tr.replaceSelectionWith(node).scrollIntoView());
                  view.focus();
                });
              }}
            />
          ) : (
            <AddressForm
              initial={format?.href ?? ""}
              onSubmit={setAddress}
              onRemove={asking.for === "mark" && format?.href ? () => setAddress(null) : undefined}
              onClose={() => {
                setAsking(null);
                act((_, view) => view.focus());
              }}
            />
          )}
        </Asking>
      )}
    </div>
  );
}

/** A small question at a place in the text. A click somewhere else takes it away. */
function Asking({ spot, onClose, children }: { spot: Spot; onClose: () => void; children: React.ReactNode }) {
  return (
    <>
      <div className="fixed inset-0 z-50" onMouseDown={onClose} />
      <Floating spot={spot} prefer="below" className="overflow-hidden">
        <div onKeyDown={(event) => event.key === "Escape" && onClose()}>{children}</div>
      </Floating>
    </>
  );
}
