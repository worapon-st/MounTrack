import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { api, type AgentRun } from "@/api";
import { useNow } from "@/features/time/use-timer";

/** The answers that are being written, by the id of their run. */
const texts = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export const useLiveText = (run: string): string => useSyncExternalStore(subscribe, () => texts.get(run) ?? "");

/** Keeps what is on screen in step with what the agent does. The window calls this once. */
export function useAgentEvents() {
  const client = useQueryClient();
  useEffect(
    () =>
      api.ai.onEvent((event) => {
        if (event.kind === "text") {
          if (event.text) texts.set(event.id, event.text);
          else texts.delete(event.id);
          listeners.forEach((notify) => notify());
          return;
        }
        if (event.kind === "suggested") void client.invalidateQueries({ queryKey: ["suggestions"] });
        void client.invalidateQueries({ queryKey: ["runs"] });
        if (event.kind === "run") void client.invalidateQueries({ queryKey: ["conversations"] });
      }),
    [client],
  );
}

/** How many seconds it worked, with the stretch that goes on now. */
export function useWorked({ workedMs, runningSince }: Pick<AgentRun, "workedMs" | "runningSince">): number {
  const now = useNow(runningSince !== null);
  return Math.round((workedMs + (runningSince ? Math.max(0, now - Date.parse(runningSince)) : 0)) / 1000);
}
