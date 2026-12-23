import { Ellipsis, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Field, FieldType, ItemRef } from "@/api";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { Select } from "@/components/ui/select";
import { deleteItems, nameOf } from "@/features/places/delete-items";
import { useShell } from "@/features/shell/shell-context";
import { AddRow } from "./add-row";
import { fieldTypes } from "./field-types";
import { NameField } from "./name-field";
import { orderItems } from "./order-items";

/** The custom fields of a space or a list. */
export function FieldsDialog({ owner, onClose }: { owner: ItemRef; onClose: () => void }) {
  const { workspace, write } = useShell();
  const [type, setType] = useState<FieldType>("text");
  const isList = owner.kind === "list";
  const { fields } = workspace.structure;
  const space = workspace.space.get(isList ? (workspace.list.get(owner.id)?.spaceId ?? "") : owner.id);
  const own = fields.filter((field) => (isList ? field.listId === owner.id : field.listId === null && field.spaceId === owner.id));
  const fromSpace = isList ? fields.filter((field) => field.listId === null && field.spaceId === space?.id) : [];

  return (
    <Dialog title={`Custom fields of ${nameOf(workspace, owner)}`} onClose={onClose} className="top-[10vh] w-[min(34rem,calc(100vw-2rem))]">
      <div className="scroll-quiet grid max-h-[70vh] gap-4 overflow-y-auto px-5 pt-1.5 pb-5">
        <p className="text-muted-foreground">
          {isList
            ? "Every task in this list gets these. A field that more lists need belongs to the space."
            : "Every task in this space gets these. You can filter, sort and show them in every view."}
        </p>
        {own.length > 0 && (
          <ul className="border-t">
            {own.map((field) => (
              <FieldRow key={field.id} field={field} all={own.map((other) => other.id)} />
            ))}
          </ul>
        )}
        {fromSpace.length > 0 && (
          <section>
            <h3 className="pb-1.5 text-meta font-normal text-muted-foreground">From {space?.name}</h3>
            <ul className="border-t text-muted-foreground">
              {fromSpace.map((field) => {
                const { icon: Icon, label } = fieldTypes[field.type];
                return (
                  <li key={field.id} className="flex h-11 items-center gap-3 border-b px-2">
                    <Icon aria-hidden className="size-4 shrink-0 stroke-[1.75]" />
                    <span className="min-w-0 flex-1 truncate">{field.name}</span>
                    <span className="text-meta">{label}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <AddRow
          label="New field"
          placeholder="Effort"
          onAdd={(name) => write({ kind: "createField", owner, name, fieldType: type, options: [] })}
        >
          <Select
            label="Type of field"
            value={type}
            options={Object.entries(fieldTypes).map(([value, { label }]) => ({ value, label }))}
            onValueChange={(value) => setType(value as FieldType)}
          />
        </AddRow>
      </div>
    </Dialog>
  );
}

function FieldRow({ field, all }: { field: Field; all: string[] }) {
  const shell = useShell();
  const { run, write } = shell;
  const item = { kind: "field", id: field.id } as const;
  const { icon: Icon, label } = fieldTypes[field.type];
  const hasOptions = field.type === "select" || field.type === "multiSelect";
  const options = field.options.map((option) => option.id);
  return (
    <li className="border-b py-1">
      <div className="flex min-h-9 items-center gap-1 pl-2">
        <Icon aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
        <NameField item={item} name={field.name} label={`Name of ${field.name}`} />
        <span className="shrink-0 px-2 text-meta text-muted-foreground">{label}</span>
        <Menu
          label={field.name}
          trigger={<IconButton icon={Ellipsis} size="sm" label={`More for ${field.name}`} />}
          items={[
            ...orderItems(run, item, all),
            "separator",
            { label: "Move to Trash", icon: Trash2, destructive: true, onSelect: () => deleteItems(shell, [item]) },
          ]}
        />
      </div>
      {hasOptions && (
        <div className="grid gap-1.5 pb-2 pl-7">
          <ul aria-label={`Options of ${field.name}`}>
            {field.options.map((option) => {
              const ref = { kind: "fieldOption", id: option.id } as const;
              return (
                <li key={option.id} className="flex items-center gap-1">
                  <NameField item={ref} name={option.name} label={`Name of the option ${option.name}`} />
                  <Menu
                    label={option.name}
                    trigger={<IconButton icon={Ellipsis} size="sm" label={`More for ${option.name}`} />}
                    items={[
                      ...orderItems(run, ref, options),
                      "separator",
                      { label: "Move to Trash", icon: Trash2, destructive: true, onSelect: () => deleteItems(shell, [ref]) },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
          <AddRow
            label={`New option for ${field.name}`}
            placeholder="Add an option"
            onAdd={(name) => write({ kind: "createFieldOption", fieldId: field.id, name })}
          />
        </div>
      )}
    </li>
  );
}
