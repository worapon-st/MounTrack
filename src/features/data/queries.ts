import { queryOptions, useQuery } from "@tanstack/react-query";
import { api, type ItemRef } from "@/api";

// All tasks are kept in memory, so views open and filter without asking again.
// Comparing thousands of them piece by piece on every edit would cost more than it saves.
export const structureQuery = queryOptions({ queryKey: ["structure"], queryFn: api.load.structure, structuralSharing: false });
export const tasksQuery = queryOptions({ queryKey: ["tasks"], queryFn: api.load.tasks, structuralSharing: false });

export const taskQuery = (id: string) => queryOptions({ queryKey: ["task", id], queryFn: () => api.load.task(id) });
export const trashQuery = queryOptions({ queryKey: ["trash"], queryFn: api.load.trash });
export const changesQuery = (item: ItemRef) =>
  queryOptions({ queryKey: ["changes", item.kind, item.id], queryFn: () => api.load.changes(item) });

/** The description and checklist of one task. */
export function useTaskDetail(id: string) {
  return useQuery(taskQuery(id));
}
