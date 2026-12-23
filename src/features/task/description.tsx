import { useState } from "react";
import { MarkdownEditor } from "@/features/editor/markdown-editor";
import { useChangeDetail } from "./use-changes";

/** Descriptions that could not be saved, by task, until they can. */
const unsaved = new Map<string, string>();

/** What the task is about. It saves itself after a second without typing, and on leaving. */
export function Description({ taskId, value }: { taskId: string; value: string }) {
  const change = useChangeDetail(taskId);
  const [refused, setRefused] = useState(unsaved.has(taskId) ? "This text is not saved yet." : undefined);
  async function save(description: string) {
    const reason = await change(
      { kind: "editTasks", ids: [taskId], edits: [{ set: "description", to: description }] },
      (detail) => ({ ...detail, description }),
    );
    if (reason === undefined) unsaved.delete(taskId);
    else unsaved.set(taskId, description);
    setRefused(reason);
    return reason;
  }
  return (
    <div>
      <MarkdownEditor
        label="Description"
        placeholder="Add a description, or type [[ to link to a doc"
        value={unsaved.get(taskId) ?? value}
        idle={1000}
        onSave={save}
      />
      {refused && (
        <p role="alert" className="pt-1.5 text-meta text-destructive">
          {refused} Your text is still here. It is saved when you change it or leave the field.
        </p>
      )}
    </div>
  );
}
