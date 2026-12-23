import { editorViewCtx } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import { toggleMark } from "@milkdown/kit/prose/commands";
import type { EditorState } from "@milkdown/kit/prose/state";
import { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, isInTable } from "@milkdown/kit/prose/tables";
import {
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Bold,
  Code,
  Italic,
  Link,
  Strikethrough,
  TableColumnsSplit,
  TableRowsSplit,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";

const marks: { name: string; label: string; icon: LucideIcon; keys?: string[] }[] = [
  { name: "strong", label: "Bold", icon: Bold, keys: ["Ctrl", "B"] },
  { name: "emphasis", label: "Italic", icon: Italic, keys: ["Ctrl", "I"] },
  { name: "strike_through", label: "Strike through", icon: Strikethrough, keys: ["Ctrl", "Alt", "X"] },
  { name: "inlineCode", label: "Code", icon: Code, keys: ["Ctrl", "E"] },
];

/** What the bar over the text shows, taken from where the cursor is. */
export interface Format {
  kind: "text" | "table";
  on: string[];
  href: string;
}

export function formatAt(state: EditorState): Format | null {
  const { selection, schema } = state;
  const { from, to, empty, $from } = selection;
  if (!empty && $from.parent.isTextblock && !$from.parent.type.spec.code && state.doc.textBetween(from, to).trim() !== "") {
    const on = Object.entries(schema.marks).filter(([, mark]) => state.doc.rangeHasMark(from, to, mark));
    let href = "";
    state.doc.nodesBetween(from, to, (node) => {
      href ||= (node.marks.find((mark) => mark.type.name === "link")?.attrs["href"] as string | undefined) ?? "";
    });
    return { kind: "text", on: on.map(([name]) => name), href };
  }
  return isInTable(state) ? { kind: "table", on: [], href: "" } : null;
}

type FormatBarProps = { format: Format; act: (work: (ctx: Ctx) => void) => void; onLink: () => void };

export function FormatBar({ format, act, onLink }: FormatBarProps) {
  if (format.kind === "table") return <TableBar act={act} />;
  const toggle = (name: string) =>
    act((ctx) => {
      const view = ctx.get(editorViewCtx);
      const type = view.state.schema.marks[name];
      if (type) toggleMark(type)(view.state, view.dispatch);
      view.focus();
    });
  return (
    <div role="toolbar" aria-label="Text style" className="flex gap-0.5 p-1">
      {marks.map(({ name, label, icon, keys }) => (
        <IconButton key={name} icon={icon} label={label} size="sm" aria-pressed={format.on.includes(name)} onClick={() => toggle(name)} {...(keys && { keys })} />
      ))}
      <IconButton icon={Link} label="Link" size="sm" aria-pressed={format.href !== ""} onClick={onLink} />
    </div>
  );
}

const tableTools = [
  { label: "Add a row below", icon: BetweenVerticalStart, run: addRowAfter },
  { label: "Add a column after", icon: BetweenHorizontalStart, run: addColumnAfter },
  { label: "Delete the row", icon: TableRowsSplit, run: deleteRow },
  { label: "Delete the column", icon: TableColumnsSplit, run: deleteColumn },
  { label: "Delete the table", icon: Trash2, run: deleteTable },
];

function TableBar({ act }: Pick<FormatBarProps, "act">) {
  return (
    <div role="toolbar" aria-label="Table" className="flex gap-0.5 p-1">
      {tableTools.map(({ label, icon, run }) => (
        <IconButton
          key={label}
          icon={icon}
          label={label}
          size="sm"
          onClick={() =>
            act((ctx) => {
              const view = ctx.get(editorViewCtx);
              run(view.state, view.dispatch);
              view.focus();
            })
          }
        />
      ))}
    </div>
  );
}
