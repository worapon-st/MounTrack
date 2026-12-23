import type { Suggestion, Task, ViewConfig } from "@/api";
import { predict } from "@/api/predict";
import { buildWorkspace, listsIn, type Scope, type Workspace } from "@/features/data/workspace";
import { arrange } from "@/features/views/arrange";

/** A task that is not there yet, and what would make it. */
export interface Ghost {
  task: Task;
  suggestion: Suggestion;
}

/** What waits for me, by where it would go. */
export interface Waiting {
  all: Suggestion[];
  /** Changes of a task, by its id. */
  tasks: ReadonlyMap<string, Suggestion[]>;
  /** New subtasks, by the id of their task. */
  subtasks: ReadonlyMap<string, Suggestion[]>;
  /** New tasks that are not inside another one. */
  ghosts: Ghost[];
  /** New text at the end of a doc, by its id. */
  docs: ReadonlyMap<string, Suggestion[]>;
  newDocs: Suggestion[];
  /** What a note would become, by its id. */
  notes: ReadonlyMap<string, Suggestion[]>;
}

export function sortWaiting(all: Suggestion[], workspace: Workspace): Waiting {
  const by = (key: (suggestion: Suggestion) => string | null) => {
    const found = new Map<string, Suggestion[]>();
    for (const suggestion of all) {
      const id = key(suggestion);
      if (id) found.set(id, [...(found.get(id) ?? []), suggestion]);
    }
    return found;
  };
  return {
    all,
    tasks: by(({ action }) => (action.kind === "editTasks" ? (action.ids[0] ?? null) : null)),
    subtasks: by(({ action }) => (action.kind === "createTask" ? action.parentId : null)),
    ghosts: all.flatMap((suggestion) => ghostOf(suggestion, workspace) ?? []),
    docs: by(({ action }) => (action.kind === "appendToDoc" ? action.id : action.kind === "messageToDoc" ? action.docId : null)),
    newDocs: all.filter(({ action }) => action.kind === "createDoc"),
    notes: by(({ action }) => (action.kind === "messageToTask" || action.kind === "messageToDoc" ? action.id : null)),
  };
}

/** The new task as it would be, so every view can draw it where it belongs. */
function ghostOf(suggestion: Suggestion, workspace: Workspace): Ghost | null {
  const { action, id, createdAt } = suggestion;
  if (action.kind !== "messageToTask" && !(action.kind === "createTask" && action.parentId === null)) return null;
  if (!workspace.list.has(action.listId)) return null;
  const statuses = workspace.statusesOf(action.listId);
  const status = statuses.find(({ category }) => category === "notStarted") ?? statuses[0];
  if (!status) return null;
  const plain: Task = {
    id,
    listId: action.listId,
    parentId: null,
    title: action.title,
    statusId: status.id,
    priority: "none",
    startDate: null,
    dueDate: null,
    dueTime: null,
    estimateMinutes: null,
    trackedSeconds: 0,
    repeat: null,
    sortKey: "",
    createdAt,
    updatedAt: createdAt,
    tags: [],
    blockedBy: [],
    fields: {},
    checklistDone: 0,
    checklistTotal: 0,
  };
  const { tasks } = predict({ structure: workspace.structure, tasks: [plain] }, { kind: "editTasks", ids: [id], edits: action.edits });
  return { task: tasks[0] ?? plain, suggestion };
}

/** A task with everything that is suggested for it. */
export function withSuggested(task: Task, suggestions: readonly Suggestion[], { structure }: Workspace): Task {
  const actions = suggestions.filter(({ outOfDate }) => outOfDate === null).map(({ action }) => action);
  return actions.reduce(predict, { structure, tasks: [task] }).tasks[0] ?? task;
}

/** New tasks in the columns or sections of a view, by the id of the group. A filter does not hide them. */
export function placeGhosts(ghosts: Ghost[], workspace: Workspace, scope: Scope, config: ViewConfig, today: string): ReadonlyMap<string, Ghost[]> {
  if (ghosts.length === 0) return new Map();
  const of = new Map(ghosts.map((ghost) => [ghost.task.id, ghost]));
  const only = buildWorkspace(workspace.structure, ghosts.map(({ task }) => task));
  return new Map(arrange(only, scope, { ...config, filters: [] }, today).map(({ id, tasks }) => [id, tasks.flatMap((task) => of.get(task.id) ?? [])]));
}

/** Everything that would change the tasks of a place. */
export function waitingIn({ all, ghosts }: Waiting, workspace: Workspace, scope: Scope): Suggestion[] {
  const lists = new Set(listsIn(workspace, scope).map(({ id }) => id));
  const fresh = new Set(ghosts.filter(({ task }) => lists.has(task.listId)).map(({ suggestion }) => suggestion.id));
  // A change of a subtask shows inside its task.
  const inside = (id: string | null | undefined) => {
    const task = workspace.task.get(id ?? "");
    return task !== undefined && task.parentId === null && lists.has(task.listId);
  };
  return all.filter(({ id, action }) => fresh.has(id) || (action.kind === "editTasks" && inside(action.ids[0])) || (action.kind === "createTask" && inside(action.parentId)));
}

/** A task on the days it would have. */
export interface Move {
  task: Task;
  suggestions: Suggestion[];
  /** It is not there yet. */
  isNew: boolean;
}

/** The tasks of a place that would get other dates, and the new ones. */
export function movesIn({ tasks, ghosts }: Waiting, workspace: Workspace, scope: Scope): Move[] {
  if (tasks.size === 0 && ghosts.length === 0) return [];
  const lists = new Set(listsIn(workspace, scope).map(({ id }) => id));
  const moved = [...tasks].flatMap(([id, own]): Move[] => {
    const task = workspace.task.get(id);
    if (!task || task.parentId !== null || !lists.has(task.listId)) return [];
    const suggestions = own.filter(({ outOfDate, action }) => outOfDate === null && action.kind === "editTasks" && action.edits.some(({ set }) => set === "due" || set === "start" || set === "shift"));
    const next = withSuggested(task, suggestions, workspace);
    return next.dueDate === task.dueDate && next.startDate === task.startDate ? [] : [{ task: next, suggestions, isNew: false }];
  });
  const fresh = ghosts.filter(({ task, suggestion }) => lists.has(task.listId) && suggestion.outOfDate === null);
  return [...moved, ...fresh.map(({ task, suggestion }) => ({ task, suggestions: [suggestion], isNew: true }))];
}
