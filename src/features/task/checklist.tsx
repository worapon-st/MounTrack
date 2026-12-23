import { Ellipsis, Trash2 } from "lucide-react";
import { useRef } from "react";
import type { ChecklistItem, TaskDetail } from "@/api";
import { bySortKey, keyAfter } from "@/api/predict";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { AddLine } from "./add-line";
import { InlineText } from "./inline-text";
import { Rows } from "./rows";
import { countOf, Section } from "./section";
import { complain, useChangeDetail } from "./use-changes";

type ChecklistProps = { taskId: string; items: ChecklistItem[]; autoFocus: boolean };
type Items = (items: ChecklistItem[]) => ChecklistItem[];

/** Small steps that need no status or date of their own. */
export function Checklist({ taskId, items, autoFocus }: ChecklistProps) {
  const change = useChangeDetail(taskId);
  const add = useRef<HTMLInputElement>(null);
  const inItems = (update: Items) => (detail: TaskDetail) => ({ ...detail, checklist: update(detail.checklist) });

  const edit = (item: ChecklistItem, patch: Partial<ChecklistItem>) => {
    const { id, text, done } = { ...item, ...patch };
    return change(
      { kind: "editChecklistItem", id, text, done },
      inItems((all) => all.map((other) => (other.id === id ? { ...other, ...patch } : other))),
    );
  };
  const remove = (id: string) =>
    void change({ kind: "delete", items: [{ kind: "checklistItem", id }] }, inItems((all) => all.filter((item) => item.id !== id))).then(complain);
  const place = (id: string, after: string | null) =>
    void change(
      { kind: "place", item: { kind: "checklistItem", id }, after },
      inItems((all) => all.map((item) => (item.id === id ? { ...item, sortKey: keyAfter(all, after) } : item)).sort(bySortKey)),
    ).then(complain);

  return (
    <Section title="Checklist" note={countOf(items.filter((item) => item.done).length, items.length)}>
      <Rows label="Checklist" items={items} onPlace={place}>
        {(item, moves) => (
          <StepRow
            item={item}
            moves={moves}
            onTick={(done) => void edit(item, { done }).then(complain)}
            onSave={(text) => edit(item, { text })}
            onRemove={() => remove(item.id)}
            onLast={() => add.current?.focus()}
          />
        )}
      </Rows>
      <AddLine
        ref={add}
        label="Add a step"
        autoFocus={autoFocus}
        onAdd={(text) => change({ kind: "addChecklistItem", taskId, text }, (detail) => detail)}
      />
    </Section>
  );
}

type StepRowProps = {
  item: ChecklistItem;
  moves: MenuItem[];
  onTick: (done: boolean) => void;
  onSave: (text: string) => Promise<string | undefined>;
  onRemove: () => void;
  /** There is no step after this one to go to. */
  onLast: () => void;
};

function StepRow({ item, moves, onTick, onSave, onRemove, onLast }: StepRowProps) {
  const beside = (field: HTMLElement, side: "nextElementSibling" | "previousElementSibling") =>
    field.closest("li")?.[side]?.querySelector("textarea");
  return (
    <>
      <Checkbox hideLabel label={`Done: ${item.text}`} checked={item.done} onCheckedChange={onTick} />
      <InlineText
        label="Step"
        value={item.text}
        required="Write what the step is, or remove it with Backspace."
        className={cn("my-0", item.done && "text-muted-foreground line-through focus:text-foreground focus:no-underline")}
        onSave={onSave}
        onEnter={(field) => {
          const next = beside(field, "nextElementSibling");
          if (next) next.focus();
          else onLast();
        }}
        onRemove={(field) => {
          const previous = beside(field, "previousElementSibling") ?? beside(field, "nextElementSibling");
          if (previous) previous.focus();
          else onLast();
          onRemove();
        }}
      />
      <Menu
        label={item.text}
        items={[...moves, "separator", { label: "Remove", icon: Trash2, destructive: true, onSelect: onRemove }]}
        trigger={
          <IconButton
            icon={Ellipsis}
            size="sm"
            label={`More for ${item.text}`}
            className="opacity-0 group-focus-within/item:opacity-100 group-hover/item:opacity-100 data-[state=open]:opacity-100"
          />
        }
      />
    </>
  );
}
