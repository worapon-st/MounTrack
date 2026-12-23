import { useState } from "react";
import type { Action, AppError, Field, FieldValue, Task } from "@/api";
import { DatePicker } from "@/components/ui/date-picker";
import { OptionList } from "@/components/ui/option-list";
import { toast } from "@/components/ui/toast";
import { useShell } from "@/features/shell/shell-context";
import { parseNumber } from "@/lib/number";

type FieldPickerProps = { field: Field; task: Task; onDone: () => void };

/** Changes the value of a custom field of one task. It goes inside a Popover. */
export function FieldPicker({ field, task, onDone }: FieldPickerProps) {
  const { run, write } = useShell();
  const value = task.fields[field.id];
  const edit = (to: FieldValue | null): Action => ({
    kind: "editTasks",
    ids: [task.id],
    edits: [{ set: "field", to: { id: field.id, value: to } }],
  });
  const save = (to: FieldValue | null) => run(edit(to));
  const finish = (to: FieldValue | null) => {
    save(to);
    onDone();
  };

  switch (field.type) {
    case "checkbox":
      return (
        <OptionList
          label={field.name}
          placeholder={field.name}
          options={[
            { value: "yes", label: "Checked" },
            { value: "no", label: "Not checked" },
          ]}
          selected={[value === true ? "yes" : "no"]}
          onSelect={(next) => finish(next === "yes" ? true : null)}
        />
      );
    case "date":
      return <DatePicker label={field.name} value={typeof value === "string" ? value : null} onChange={finish} />;
    case "select":
    case "multiSelect": {
      const chosen = Array.isArray(value) ? value : [];
      const multiple = field.type === "multiSelect";
      const choose = (id: string) => {
        if (!multiple) finish(chosen.includes(id) ? null : [id]);
        else save(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]);
      };
      return (
        <OptionList
          multiple={multiple}
          label={field.name}
          placeholder={`Set ${field.name.toLocaleLowerCase()}`}
          emptyText="No options yet. Type a name to make one."
          options={field.options.map(({ id, name }) => ({ value: id, label: name }))}
          selected={chosen}
          onSelect={choose}
          onCreate={(name) =>
            write({ kind: "createFieldOption", fieldId: field.id, name }).then(
              ({ id }) => id && choose(id),
              (error: AppError) => toast({ message: error.message, tone: "error" }),
            )
          }
        />
      );
    }
    default:
      return (
        <TextValue field={field} value={value === undefined ? "" : String(value)} onSave={(to) => write(edit(to)).then(onDone)} />
      );
  }
}

type TextValueProps = { field: Field; value: string; onSave: (value: FieldValue | null) => Promise<unknown> };

/** Text, a number or an address. Enter saves it. */
function TextValue({ field, value, onSave }: TextValueProps) {
  const [text, setText] = useState(value);
  const [error, setError] = useState<string>();

  async function submit() {
    const typed = text.trim();
    const read = field.type === "number" && typed !== "" ? parseNumber(typed) : typed || null;
    if (typed !== "" && read === null) return setError("Write a number, such as 1250 or 12.5.");
    try {
      await onSave(read);
    } catch (reason) {
      setError((reason as AppError).message);
    }
  }

  return (
    <form
      noValidate
      className="grid w-72 max-w-full gap-1.5 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <input
        autoFocus
        aria-label={field.name}
        aria-invalid={error ? true : undefined}
        value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setText(event.target.value);
          setError(undefined);
        }}
        className="h-8.5 w-full rounded-md border border-input bg-background px-3 aria-invalid:border-destructive"
      />
      {error && (
        <p role="alert" className="text-meta text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
