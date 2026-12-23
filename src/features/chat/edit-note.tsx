import { useId, type KeyboardEvent } from "react";
import { useDraft } from "@/features/task/use-draft";

type EditNoteProps = { label?: string; body: string; onSave: (body: string) => Promise<string | undefined>; onDone: () => void };

/** The text of a note or a comment while it is changed. Enter or leaving keeps it, Escape does not. */
export function EditNote({ label = "Note", body, onSave, onDone }: EditNoteProps) {
  const draft = useDraft({ value: body, onSave, clean: (text) => text.trim() });
  const error = useId();

  async function finish(field: HTMLElement, stay: boolean) {
    const row = field.closest("li");
    if ((await draft.save()) !== undefined) return;
    onDone();
    if (stay) row?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    const field = event.currentTarget;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      draft.restore();
      onDone();
      field.closest("li")?.focus();
    } else if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void finish(field, true);
    }
  }

  return (
    <div>
      <textarea
        autoFocus
        rows={1}
        aria-label={label}
        aria-invalid={draft.refused ? true : undefined}
        aria-describedby={draft.refused ? error : undefined}
        value={draft.text}
        onFocus={(event) => event.target.setSelectionRange(event.target.value.length, event.target.value.length)}
        onChange={(event) => draft.change(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={(event) => void finish(event.currentTarget, false)}
        className="field-sizing-content w-full resize-none rounded-sm bg-transparent text-body leading-[1.55] wrap-anywhere outline-offset-6"
      />
      {draft.refused && (
        <p id={error} role="alert" className="pt-1.5 text-meta text-destructive">
          {draft.refused}
        </p>
      )}
    </div>
  );
}
