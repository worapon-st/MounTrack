import { useId } from "react";
import { TextArea } from "@/components/ui/text-area";
import { useChangeDetail } from "./use-changes";
import { useDraft } from "./use-draft";

/** Descriptions that could not be saved, by task, until they can. */
const unsaved = new Map<string, string>();

/** Markdown as plain text. It saves itself after a second without typing, and on leaving. */
export function Description({ taskId, value }: { taskId: string; value: string }) {
  const change = useChangeDetail(taskId);
  const id = useId();
  const draft = useDraft({
    value,
    idle: 1000,
    unsaved: unsaved.get(taskId),
    onSave: async (description) => {
      const reason = await change(
        { kind: "editTasks", ids: [taskId], edits: [{ set: "description", to: description }] },
        (detail) => ({ ...detail, description }),
      );
      if (reason === undefined) unsaved.delete(taskId);
      else unsaved.set(taskId, description);
      return reason;
    },
  });
  return (
    <div>
      <TextArea
        label="Description"
        placeholder="Add a description"
        value={draft.text}
        aria-invalid={draft.refused ? true : undefined}
        aria-describedby={draft.refused ? id : undefined}
        onChange={(event) => draft.change(event.target.value)}
        onBlur={() => void draft.save()}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
      />
      {draft.refused && (
        <p id={id} role="alert" className="pt-1.5 text-meta text-destructive">
          {draft.refused} Your text is still here. It is saved when you change it or leave the field.
        </p>
      )}
    </div>
  );
}
