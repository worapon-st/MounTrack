import { useQueryClient } from "@tanstack/react-query";
import type { AppError } from "@/api";
import { docQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";

/** Texts that could not be saved, by doc, until they can. */
export const unsavedDocs = new Map<string, string>();

/** Saves the text of a doc. Answers with the reason when it is refused. */
export function useSaveDoc(id: string) {
  const client = useQueryClient();
  const { write } = useShell();
  const { queryKey } = docQuery(id);
  return async (body: string): Promise<string | undefined> => {
    const answer = write({ kind: "editDoc", id, edits: [{ set: "body", to: body }] }).then(
      () => undefined,
      (error: AppError) => error.message,
    );
    // An older answer on its way would bring back what was there before.
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, (doc) => doc && { ...doc, body });
    const reason = await answer;
    if (reason === undefined) unsavedDocs.delete(id);
    else {
      unsavedDocs.set(id, body);
      void client.invalidateQueries({ queryKey });
    }
    return reason;
  };
}
