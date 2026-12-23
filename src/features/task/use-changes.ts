import { useQueryClient } from "@tanstack/react-query";
import { api, type Action, type AppError, type TaskDetail, type TaskEdit } from "@/api";
import { toast } from "@/components/ui/toast";
import { taskQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";

/** Sends a change and answers with the reason when it is refused. */
function useSend() {
  const { write } = useShell();
  return (action: Action): Promise<string | undefined> =>
    write(action).then(
      () => undefined,
      (error: AppError) => error.message,
    );
}

export function useEditTask(id: string) {
  const send = useSend();
  return (...edits: TaskEdit[]) => send({ kind: "editTasks", ids: [id], edits });
}

/** For the description and the checklist, which are loaded apart from the task. They change at once too. */
export function useChangeDetail(id: string) {
  const client = useQueryClient();
  const send = useSend();
  const { queryKey } = taskQuery(id);
  return async (action: Action, change: (detail: TaskDetail) => TaskDetail): Promise<string | undefined> => {
    const answer = send(action);
    // An older answer on its way would bring back what was there before.
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, (detail) => detail && change(detail));
    const reason = await answer;
    if (reason !== undefined) void client.invalidateQueries({ queryKey });
    return reason;
  };
}

export const complain = (reason: string | undefined) => {
  if (reason !== undefined) toast({ message: reason, tone: "error" });
};

/** Opens a web or mail address outside the app. */
export function openLink(url: string) {
  api.openUrl(url).catch((error: AppError) => complain(error.message));
}
