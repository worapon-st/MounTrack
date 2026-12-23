import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { AppError } from "@/api";
import { timeQuery } from "@/features/data/queries";
import { useWorkspace } from "@/features/shell/shell-context";
import { stretches, type Stretch } from "./totals";
import { useNow } from "./use-timer";

/** The time tracked from one day to another, up to this second. Undefined until it is loaded. */
export function useDays(from: string, to: string): { all: Stretch[] | undefined; error: AppError | null; retry: () => void } {
  const { structure, task } = useWorkspace();
  const { data, error, refetch } = useQuery(timeQuery(from, to));
  const now = useNow(structure.timer !== null);
  const all = useMemo(
    () =>
      data && stretches(data, now || undefined).filter((stretch) => stretch.day >= from && stretch.day <= to && task.has(stretch.taskId)),
    [data, now, from, to, task],
  );
  return { all, error, retry: () => void refetch() };
}
