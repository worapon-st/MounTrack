import { useQueryClient } from "@tanstack/react-query";
import { api, type AppError, type RunOrder } from "@/api";
import { useShell } from "@/features/shell/shell-context";
import { viewKeys } from "@/features/shortcuts/view-keys";
import { complain } from "@/features/task/use-changes";
import { useHere, useScope } from "./here";
import { openAgent, setPanel, usePanel } from "./panel-store";

/** Puts a request in the queue. Answers with the reason when it is refused. */
export function useAsk(): (text: string, how?: { plain?: boolean; quiet?: boolean }) => Promise<string | undefined> {
  const client = useQueryClient();
  const { settled } = useShell();
  const { conversation, plain } = usePanel();
  const { item } = useHere();
  const scope = useScope();
  return async (text, how = {}) => {
    const talks = how.plain ?? plain;
    try {
      // What I typed a moment ago is part of what it reads.
      await settled();
      const run = await api.ai.ask({ conversation, text, scope, here: item, selection: viewKeys().selected?.() ?? [], plain: talks });
      const now = { conversation: run.conversation, plain: talks };
      if (how.quiet) setPanel(now);
      else openAgent(now);
      for (const queryKey of [["runs"], ["conversations"]]) void client.invalidateQueries({ queryKey });
      return undefined;
    } catch (reason) {
      return (reason as AppError).message;
    }
  };
}

/** Pause, Stop and Continue. */
export function useSteer(): (run: string, order: RunOrder) => void {
  const client = useQueryClient();
  return (run, order) =>
    void api.ai
      .steer(run, order)
      .catch((error: AppError) => complain(error.message))
      .finally(() => void client.invalidateQueries({ queryKey: ["runs"] }));
}
