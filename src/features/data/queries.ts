import { queryOptions, useQuery } from "@tanstack/react-query";
import { api, type AiModel, type AiPlace, type ItemRef, type MessageQuery } from "@/api";
import { addDays, startOf } from "@/lib/calendar";

// All tasks are kept in memory, so views open and filter without asking again.
// Comparing thousands of them piece by piece on every edit would cost more than it saves.
export const structureQuery = queryOptions({ queryKey: ["structure"], queryFn: api.load.structure, structuralSharing: false });
export const tasksQuery = queryOptions({ queryKey: ["tasks"], queryFn: api.load.tasks, structuralSharing: false });

export const taskQuery = (id: string) => queryOptions({ queryKey: ["task", id], queryFn: () => api.load.task(id) });
export const docQuery = (id: string) => queryOptions({ queryKey: ["doc", id], queryFn: () => api.load.doc(id) });
export const versionsQuery = (id: string) => queryOptions({ queryKey: ["versions", id], queryFn: () => api.load.versions(id) });
export const backlinksQuery = (item: ItemRef) =>
  queryOptions({ queryKey: ["backlinks", item.id], queryFn: () => api.load.backlinks(item) });
export const linksQuery = queryOptions({ queryKey: ["links"], queryFn: api.load.links });
export const trashQuery = queryOptions({ queryKey: ["trash"], queryFn: api.load.trash });
export const changesQuery = (item: ItemRef) =>
  queryOptions({ queryKey: ["changes", item.kind, item.id], queryFn: () => api.load.changes(item) });
/** Under the same key, because the same things change it. */
export const progressQuery = (item: ItemRef) =>
  queryOptions({ queryKey: ["changes", item.kind, item.id, "progress"], queryFn: () => api.load.progress(item) });

/** The time tracked on these days, the last one included. */
export const timeQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: ["time", from, to],
    queryFn: () => api.load.time(startOf(from).toISOString(), startOf(addDays(to, 1)).toISOString()),
  });

/** Why the global key does not work, or null. Asking turns it on. */
export const captureKeyQuery = queryOptions({ queryKey: ["captureKey"], queryFn: api.capture.problem });

export const timelineQuery = (task: string) => queryOptions({ queryKey: ["timeline", task], queryFn: () => api.load.timeline(task) });

export const messagesQuery = (wanted: MessageQuery) =>
  queryOptions({ queryKey: ["messages", wanted.tag, wanted.including, wanted.limit], queryFn: () => api.load.messages(wanted) });

/** The description, checklist and time of one task. */
export function useTaskDetail(id: string) {
  return useQuery(taskQuery(id));
}

export const conversationsQuery = queryOptions({ queryKey: ["conversations"], queryFn: api.ai.conversations });
export const runsQuery = (conversation: string | null, limit: number) =>
  queryOptions({ queryKey: ["runs", conversation, limit], queryFn: () => api.ai.runs({ conversation, limit }) });
/** The last few runs of all conversations, with every one that is not finished. */
export const recentRunsQuery = runsQuery(null, 3);
/** What the agent suggests and I did not decide about. */
export const waitingQuery = queryOptions({ queryKey: ["suggestions", "waiting"], queryFn: () => api.ai.suggestions({ kind: "waiting" }) });
export const suggestionsQuery = (runs: string[]) =>
  queryOptions({ queryKey: ["suggestions", runs], queryFn: () => api.ai.suggestions({ kind: "runs", of: runs }), enabled: runs.length > 0 });
/** Where the chosen model runs. This asks nothing over the network. */
export const serverQuery = (place: AiPlace, model: AiModel) =>
  queryOptions({ queryKey: ["server", place, model], queryFn: () => api.ai.server(place, model) });
