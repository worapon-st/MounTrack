import type { QueryClient } from "@tanstack/react-query";
import { api, type Action, type AppError, type Delta, type ItemKind, type LogAction, type Reverted, type Task } from "@/api";
import { predict } from "@/api/predict";
import { toast } from "@/components/ui/toast";
import { formatDue, todayKey } from "@/lib/calendar";
import { structureQuery, tasksQuery, waitingQuery } from "./queries";

export type Writer = ReturnType<typeof createWriter>;

/**
 * Sends actions to the service one after another. A change shows at once and the
 * answers replace the guess when the last one is in, so quick edits never flicker.
 */
export function createWriter(client: QueryClient) {
  let queue: Promise<unknown> = Promise.resolve();
  let waiting = 0;
  let failed = false;
  let answers: Delta[] = [];

  async function send<T extends Delta | { delta: Delta } | null>(call: () => Promise<T>): Promise<T> {
    waiting += 1;
    const turn = queue.then(call);
    queue = turn.catch(() => undefined);
    try {
      const answer = await turn;
      if (answer) answers.push("delta" in answer ? answer.delta : answer);
      return answer;
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      waiting -= 1;
      // Something new must be there as soon as its maker hears about it.
      if (waiting === 0 || answers.at(-1)?.id) {
        for (const delta of answers) show(client, delta);
        answers = [];
      }
      if (waiting === 0 && failed) {
        failed = false;
        void client.invalidateQueries({ queryKey: structureQuery.queryKey });
        void client.invalidateQueries({ queryKey: tasksQuery.queryKey });
        void client.invalidateQueries({ queryKey: ["task"] });
        void client.invalidateQueries({ queryKey: ["doc"] });
        void client.invalidateQueries({ queryKey: ["suggestions"] });
      }
    }
  }

  /** Rejects with an `AppError`. For a form that shows the reason itself. */
  function write(action: Action): Promise<Delta> {
    const structure = client.getQueryData(structureQuery.queryKey);
    const tasks = client.getQueryData(tasksQuery.queryKey);
    if (structure && tasks) {
      const guess = decided(client, action).reduce(predict, { structure, tasks });
      if (guess.structure !== structure) client.setQueryData(structureQuery.queryKey, guess.structure);
      if (guess.tasks !== tasks) client.setQueryData(tasksQuery.queryKey, guess.tasks);
    }
    return send(() => api.write(action));
  }

  const complain = (error: AppError) => toast({ message: error.message, tone: "error" });

  /** The same, for a click or a key. A refusal is shown as a message. */
  function run(action: Action) {
    const finishes = action.kind === "editTasks" && action.edits.some((edit) => edit.set === "status" || edit.set === "category");
    const known = finishes ? new Set(client.getQueryData(tasksQuery.queryKey)?.map((task) => task.id)) : null;
    write(action)
      .then((delta) => {
        const back = known ? delta.tasks.filter((task) => task.repeat && !known.has(task.id)) : [];
        if (back.length > 0) toast({ message: cameBack(back) });
        if (delta.skipped > 0) toast({ message: leftOut(delta.skipped), tone: "error" });
      })
      .catch(complain);
  }

  function takeBack(call: () => Promise<Reverted | null>, word: "Undid" | "Redid", nothing: string) {
    send(call)
      .then((done) => toast({ message: done ? describe(word, done) : nothing }))
      .catch(complain);
  }

  /** Waits until everything is saved, settings and open tabs included. */
  async function settled() {
    do await new Promise((resolve) => setTimeout(resolve, 10));
    while (waiting > 0 || client.isMutating() > 0);
  }

  return {
    write,
    run,
    settled,
    /** Shows a change that was made in the capture window. */
    hear: (delta: Delta) => show(client, delta),
    undo: () => takeBack(api.undo, "Undid", "Nothing to undo."),
    redo: () => takeBack(api.redo, "Redid", "Nothing to redo."),
  };
}

/** What an action does. Approving does what was suggested, and either way the suggestion is no longer waiting. */
function decided(client: QueryClient, action: Action): Action[] {
  if (action.kind !== "approve" && action.kind !== "reject") return [action];
  const waiting = client.getQueryData(waitingQuery.queryKey) ?? [];
  const chosen = waiting.filter(({ id }) => action.ids.includes(id));
  client.setQueryData(waitingQuery.queryKey, waiting.filter((suggestion) => !chosen.includes(suggestion)));
  return action.kind === "approve" ? chosen.filter(({ outOfDate }) => outOfDate === null).map((suggestion) => suggestion.action) : [];
}

const leftOut = (count: number) =>
  count === 1 ? "One suggestion was left out, because its item changed since." : `${count} suggestions were left out, because their items changed since.`;

function show(client: QueryClient, delta: Delta) {
  if (delta.structure) client.setQueryData(structureQuery.queryKey, delta.structure);
  if (delta.tasks.length > 0 || delta.removed.length > 0) {
    client.setQueryData(tasksQuery.queryKey, (tasks) => {
      const changed = new Map(delta.tasks.map((task) => [task.id, task]));
      const removed = new Set(delta.removed);
      const kept = (tasks ?? []).flatMap((task) => {
        const now = changed.get(task.id) ?? task;
        changed.delete(task.id);
        return removed.has(task.id) ? [] : [now];
      });
      return [...kept, ...changed.values()];
    });
  }
  if (delta.reload) void client.invalidateQueries({ queryKey: tasksQuery.queryKey });
  for (const task of delta.tasks) void client.invalidateQueries({ queryKey: ["task", task.id] });
  for (const id of delta.docs) {
    void client.invalidateQueries({ queryKey: ["doc", id] });
    void client.invalidateQueries({ queryKey: ["versions", id] });
  }
  if (delta.messages) void client.invalidateQueries({ queryKey: ["messages"] });
  // A suggestion for an item that I change here no longer fits.
  void client.invalidateQueries({ queryKey: ["suggestions"] });
  if (delta.agent) for (const queryKey of [["runs"], ["conversations"]]) void client.invalidateQueries({ queryKey });
  // A link can be in any text, and its line shows the names of others.
  for (const queryKey of [["backlinks"], ["links"], ["time"]]) void client.invalidateQueries({ queryKey });
  void client.invalidateQueries({ queryKey: ["trash"] });
  void client.invalidateQueries({ queryKey: ["changes"] });
  void client.invalidateQueries({ queryKey: ["timeline"] });
}

/** The next one can be far down the list, so its day is said when it is made. */
function cameBack([first, ...more]: Task[]): string {
  if (more.length > 0) return `Made the next ${more.length + 1} repeating tasks.`;
  const day = formatDue(first?.dueDate ?? "", todayKey()).replace("Tomorrow", "tomorrow");
  return `The next “${first?.title ?? ""}” is due ${day}.`;
}

const verbs: Record<LogAction, string> = {
  create: "creating",
  update: "changing",
  delete: "deleting",
  restore: "restoring",
  purge: "emptying",
};

export const kindNames: Record<ItemKind, [one: string, many: string]> = {
  space: ["space", "spaces"],
  folder: ["folder", "folders"],
  list: ["list", "lists"],
  status: ["status", "statuses"],
  task: ["task", "tasks"],
  checklistItem: ["checklist item", "checklist items"],
  tag: ["tag", "tags"],
  field: ["field", "fields"],
  fieldOption: ["option", "options"],
  resource: ["link", "links"],
  view: ["view", "views"],
  doc: ["doc", "docs"],
  timeEntry: ["tracked time", "tracked times"],
  message: ["note", "notes"],
  comment: ["comment", "comments"],
  suggestion: ["suggestion", "suggestions"],
  conversation: ["conversation", "conversations"],
};

/** Undid changing “Write the spec”, or Undid deleting 12 tasks. */
export function describe(word: "Undid" | "Redid", { action, kind, name, count }: Omit<Reverted, "delta">): string {
  // The name is the title of its task, and that is still there.
  if (kind === "timeEntry" && count === 1) return `${word} ${action === "create" ? "tracking" : verbs[action]} time on “${name}”.`;
  return `${word} ${verbs[action]} ${count > 1 ? `${count} ${kindNames[kind][1]}` : `“${name}”`}.`;
}
