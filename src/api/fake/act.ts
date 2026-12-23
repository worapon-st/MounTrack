import { bySortKey, keyAfter, nearestStatus, predict, statusesOf } from "../predict";
import type { Action, AppError, DocEdit, ItemRef, LogAction, ProjectEdit, Structure, Task, TaskEdit } from "../types.gen";
import { nextId, nextKey, plainProject, type World } from "./build";
import { refuseCircles } from "./circles";
import { actOnDoc } from "./docs";
import { actOnMessage, changed, firstLine, withNewTagName } from "./messages";
import { finishRepeats } from "./repeat";
import { actOnComment, commentIn } from "./timeline";
import { actOnTime, stopHidden, withTime } from "./time";

/** What was deleted, with all it took along, so it can come back. */
export interface Deleted {
  item: ItemRef;
  name: string;
  place: string;
  deletedAt: string;
  world: World;
}

export interface Outcome {
  world: World;
  id: string | null;
  /** What Undo says about it. */
  label: { action: LogAction; kind: ItemRef["kind"]; name: string; count: number };
}

/** The parts of the structure that are lists. */
type Lists = Exclude<keyof Structure, "timer">;

const refuse = (message: string): never => {
  const error: AppError = { kind: "invalid", message };
  // The real service rejects with this plain object too.
   
  throw error;
};

const clean = (text: string, complaint: string) => text.trim().replace(/\s+/g, " ") || refuse(complaint);

/** The parts of the service the UI tests need. Rust tests cover the real rules. */
export function act(world: World, action: Action): Outcome {
  const outcome = run(world, action);
  return { ...outcome, world: stopHidden(world, outcome.world) };
}

function run(world: World, action: Action): Outcome {
  const { structure, tasks, details } = world;
  const label = (kind: ItemRef["kind"], name: string, act: LogAction = "create", count = 1) => ({ action: act, kind, name, count });
  const add = <K extends Lists>(key: K, item: Structure[K][number]): World => ({
    ...world,
    structure: { ...structure, [key]: [...structure[key], item] },
  });
  const predicted = (from: World = world): World => ({ ...from, ...predict(from, action) });

  switch (action.kind) {
    case "createSpace": {
      const name = clean(action.name, "Give the space a name.");
      const space = { id: nextId("space"), name, sortKey: nextKey(), createdAt: new Date().toISOString() };
      const statuses = (["To do", "In progress", "Review", "Done"] as const).map((status, i) => ({
        id: nextId("status"),
        spaceId: space.id,
        listId: null,
        name: status,
        category: (["notStarted", "active", "active", "done"] as const)[i] ?? "active",
        sortKey: nextKey(),
      }));
      const next = add("spaces", space);
      return {
        id: space.id,
        label: label("space", name),
        world: { ...next, structure: { ...next.structure, statuses: [...structure.statuses, ...statuses] } },
      };
    }
    case "createFolder": {
      const name = clean(action.name, "Give the folder a name.");
      const folder = { id: nextId("folder"), spaceId: action.spaceId, name, sortKey: nextKey(), project: plainProject };
      return { id: folder.id, label: label("folder", name), world: add("folders", folder) };
    }
    case "createList": {
      const name = clean(action.name, "Give the list a name.");
      const { spaceId, folderId } = action;
      const list = { id: nextId("list"), spaceId, folderId, name, sortKey: nextKey(), project: plainProject };
      return { id: list.id, label: label("list", name), world: add("lists", list) };
    }
    case "moveList": {
      const lists = structure.lists.map((list) =>
        list.id === action.id ? { ...list, spaceId: action.spaceId, folderId: action.folderId } : list,
      );
      const next = { ...structure, lists };
      const fitted = tasks.map((task) => (task.listId === action.id ? fit(next, structure, task) : task));
      return {
        id: null,
        label: label("list", lists.find((list) => list.id === action.id)?.name ?? "", "update"),
        world: { ...world, structure: next, tasks: fitted },
      };
    }
    case "addResource": {
      const doc = action.url.startsWith("doc:");
      if (doc && !structure.docs.some(({ id }) => `doc:${id}` === action.url)) refuse("That doc is no longer here.");
      if (!doc && !/^\S+\.\S+$|^mailto:\S+$/.test(action.url.trim())) refuse("That is not a web address. It starts with https://.");
      const url = /^(https?|mailto|doc):/.test(action.url) ? action.url.trim() : `https://${action.url.trim()}`;
      const name = action.name.trim() || url;
      const resource = { id: nextId("resource"), item: action.item, name, url, sortKey: nextKey() };
      return { id: resource.id, label: label("resource", name), world: add("resources", resource) };
    }
    case "createTask": {
      const title = clean(action.title, "Give the task a title.");
      const parent = tasks.find((task) => task.id === action.parentId);
      const listId = parent?.listId ?? action.listId;
      const set = statusesOf(structure, listId);
      const at = new Date().toISOString();
      const task: Task = {
        id: nextId("task"),
        listId,
        parentId: parent?.id ?? null,
        title,
        statusId: (set.find((status) => status.category === "notStarted") ?? set[0])?.id ?? refuse("That list is no longer here."),
        priority: "none",
        startDate: null,
        dueDate: null,
        dueTime: null,
        estimateMinutes: null,
        trackedSeconds: 0,
        repeat: null,
        sortKey: nextKey(),
        createdAt: at,
        updatedAt: at,
        tags: [],
        blockedBy: [],
        fields: {},
        checklistDone: 0,
        checklistTotal: 0,
      };
      const description = action.edits.find((edit) => edit.set === "description")?.to ?? "";
      const next: World = { ...world, tasks: [...tasks, task], details: { ...details, [task.id]: { description, checklist: [] } } };
      const edited = act(next, { kind: "editTasks", ids: [task.id], edits: action.edits });
      return { id: task.id, label: label("task", title), world: edited.world };
    }
    case "editTasks": {
      const from = withTags(world, action.edits);
      const edits = action.edits.map((edit) => {
        if (edit.set === "title") return { ...edit, to: clean(edit.to, "Give the task a title.") };
        return edit.set === "addTag" ? { ...edit, to: tagName(edit.to) } : edit;
      });
      refuseCircles(world.tasks, action.ids, edits, refuse);
      const next: World = { ...from, ...predict(from, { ...action, edits }) };
      if (action.edits.some((edit) => edit.set === "repeat" && edit.to) && next.tasks.some((task) => task.repeat && task.parentId)) {
        refuse("A subtask comes back with its task. Set the repeat there.");
      }
      const late = next.tasks.find((task) => action.ids.includes(task.id) && task.startDate && task.dueDate && task.startDate > task.dueDate);
      if (late) refuse(`The start date of “${late.title}” would be after the due date.`);
      const description = action.edits.find((edit) => edit.set === "description")?.to;
      if (description !== undefined) {
        next.details = { ...details };
        for (const id of action.ids) next.details[id] = { checklist: details[id]?.checklist ?? [], description };
        // The description is not part of a task, but its change is a change of the task.
        next.tasks = next.tasks.map((task) => (action.ids.includes(task.id) ? { ...task, updatedAt: new Date().toISOString() } : task));
      }
      const title = next.tasks.find((task) => task.id === action.ids[0])?.title ?? "";
      return { id: null, label: label("task", title, "update", action.ids.length), world: finishRepeats(world, next, action.ids) };
    }
    case "addChecklistItem": {
      const text = clean(action.text, "Write what the step is.");
      const step = { id: nextId("step"), text, done: false, sortKey: nextKey() };
      return {
        id: step.id,
        label: label("checklistItem", text),
        world: withSteps(world, action.taskId, (steps) => [...steps, step]),
      };
    }
    case "editChecklistItem": {
      const text = clean(action.text, "Write what the step is.");
      return {
        id: null,
        label: label("checklistItem", text, "update"),
        world: withSteps(world, taskOfStep(world, action.id), (steps) =>
          steps.map((step) => (step.id === action.id ? { ...step, text, done: action.done } : step)),
        ),
      };
    }
    case "createStatus": {
      const name = clean(action.name, "Give the status a name.");
      const listId = action.owner.kind === "list" ? action.owner.id : null;
      const spaceId = listId ? (structure.lists.find((list) => list.id === listId)?.spaceId ?? "") : action.owner.id;
      const status = { id: nextId("status"), spaceId, listId, name, category: action.category, sortKey: nextKey() };
      return { id: status.id, label: label("status", name), world: add("statuses", status) };
    }
    case "setStatusCategory": {
      const statuses = structure.statuses.map((s) => (s.id === action.id ? { ...s, category: action.category } : s));
      const name = statuses.find((status) => status.id === action.id)?.name ?? "";
      return { id: null, label: label("status", name, "update"), world: { ...world, structure: { ...structure, statuses } } };
    }
    case "deleteStatus": {
      const name = structure.statuses.find((status) => status.id === action.id)?.name ?? "";
      return {
        id: null,
        label: label("status", name, "delete"),
        world: {
          ...world,
          structure: { ...structure, statuses: structure.statuses.filter((status) => status.id !== action.id) },
          tasks: tasks.map((task) => (task.statusId === action.id ? { ...task, statusId: action.replacement } : task)),
        },
      };
    }
    case "setOwnStatuses": {
      const list = structure.lists.find((candidate) => candidate.id === action.listId);
      const current = statusesOf(structure, action.listId);
      const statuses = action.own
        ? [...structure.statuses, ...current.map((s) => ({ ...s, id: nextId("status"), listId: action.listId, sortKey: nextKey() }))]
        : structure.statuses.filter((status) => status.listId !== action.listId);
      const next = { ...structure, statuses };
      return {
        id: null,
        label: label("list", list?.name ?? "", "update"),
        world: {
          ...world,
          structure: next,
          tasks: tasks.map((task) => (task.listId === action.listId ? fit(next, structure, task) : task)),
        },
      };
    }
    case "createField": {
      const name = clean(action.name, "Give the field a name.");
      const listId = action.owner.kind === "list" ? action.owner.id : null;
      const spaceId = listId ? (structure.lists.find((list) => list.id === listId)?.spaceId ?? "") : action.owner.id;
      const options = action.options.map((option) => ({ id: nextId("option"), name: option, sortKey: nextKey() }));
      const field = { id: nextId("field"), spaceId, listId, name, type: action.fieldType, options, sortKey: nextKey() };
      return { id: field.id, label: label("field", name), world: add("fields", field) };
    }
    case "createFieldOption": {
      const option = { id: nextId("option"), name: clean(action.name, "Give the option a name."), sortKey: nextKey() };
      const fields = structure.fields.map((f) => (f.id === action.fieldId ? { ...f, options: [...f.options, option] } : f));
      return { id: option.id, label: label("fieldOption", option.name), world: { ...world, structure: { ...structure, fields } } };
    }
    case "createView": {
      const name = clean(action.name, "Give the view a name.");
      const { scope, layout, config } = action;
      const view = { id: nextId("view"), scope, layout, name, config, sortKey: nextKey() };
      return { id: view.id, label: label("view", name), world: add("views", view) };
    }
    case "saveView": {
      const { id, scope, layout, config } = action;
      const known = structure.views.find((view) =>
        id ? view.id === id : view.name === null && view.layout === layout && view.scope.id === scope.id,
      );
      if (!known) {
        const view = { id: nextId("view"), scope, layout, name: null, config, sortKey: nextKey() };
        return { id: null, label: label("view", ""), world: add("views", view) };
      }
      const views = structure.views.map((view) => (view.id === known.id ? { ...view, config } : view));
      return { id: null, label: label("view", "", "update"), world: { ...world, structure: { ...structure, views } } };
    }
    case "rename": {
      const name = clean(action.name, `Give the ${action.item.kind} a name.`);
      const from = action.item.kind === "tag" ? withNewTagName(world, action.item.id, name) : world;
      return { id: null, label: label(action.item.kind, name, "update"), world: { ...from, ...predict(from, { ...action, name }) } };
    }
    case "delete": {
      const [first] = action.items;
      const steps = action.items.filter((item) => item.kind === "checklistItem");
      const without = steps.reduce(
        (now, step) => withSteps(now, taskOfStep(now, step.id), (all) => all.filter(({ id }) => id !== step.id)),
        world,
      );
      if (first?.kind === "message") {
        const messages = world.messages.filter(({ id }) => !action.items.some((item) => item.id === id));
        return { id: null, label: label("message", nameOf(world, first), "delete", action.items.length), world: { ...world, messages } };
      }
      if (first?.kind === "comment") {
        const timeline = world.timeline.filter(({ id }) => !action.items.some((item) => item.id === id));
        return { id: null, label: label("comment", nameOf(world, first), "delete", action.items.length), world: { ...world, timeline } };
      }
      return {
        id: null,
        label: label(first?.kind ?? "task", first ? nameOf(world, first) : "", "delete", action.items.length),
        world: withTime(
          predicted(without),
          without.time.filter((entry) => !action.items.some(({ id }) => id === entry.id)),
        ),
      };
    }
    case "place": {
      const { item, after } = action;
      const place = (steps: Steps) =>
        steps.map((step) => (step.id === item.id ? { ...step, sortKey: keyAfter(steps, after) } : step)).sort(bySortKey);
      const placed = item.kind === "checklistItem" ? withSteps(world, taskOfStep(world, item.id), place) : predicted();
      return { id: null, label: label(item.kind, nameOf(world, item), "update"), world: placed };
    }
    case "editProject": {
      const from = withTags(world, action.edits);
      const edits = action.edits.map((edit) => (edit.set === "addTag" ? { ...edit, to: tagName(edit.to) } : edit));
      return {
        id: null,
        label: label(action.item.kind, nameOf(world, action.item), "update"),
        world: { ...from, ...predict(from, { ...action, edits }) },
      };
    }
    case "createDoc":
    case "editDoc":
    case "appendToDoc": {
      const done = actOnDoc(withTags(world, action.kind === "editDoc" ? cleanTags(action.edits) : []), cleanDoc(action), refuse);
      return { id: done.id, label: label("doc", done.title, action.kind === "createDoc" ? "create" : "update"), world: done.world };
    }
    case "createMessage":
    case "editMessage": {
      const done = actOnMessage(world, action, refuse);
      return { id: done.id, label: label("message", firstLine(done.body), action.kind === "createMessage" ? "create" : "update"), world: done.world };
    }
    case "addComment":
    case "editComment": {
      const done = actOnComment(world, action, refuse);
      return { id: done.id, label: label("comment", firstLine(done.body), action.kind === "addComment" ? "create" : "update"), world: done.world };
    }
    case "messageToTask": {
      const known = world.messages.find((message) => message.id === action.id)?.taskId;
      if (tasks.some((task) => task.id === known)) refuse("This note already is a task.");
      const { listId, title, edits } = action;
      const made = act(world, { kind: "createTask", listId, parentId: null, title, edits });
      return { ...made, world: changed(made.world, action.id, { taskId: made.id }) };
    }
    case "messageToDoc": {
      const text = world.messages.find((message) => message.id === action.id)?.body ?? refuse("That item is no longer here. It may be in Trash.");
      const added = act(world, { kind: "appendToDoc", id: action.docId, text });
      return { ...added, world: changed(added.world, action.id, { docId: action.docId }) };
    }
    case "startTimer":
    case "stopTimer":
    case "addTime":
    case "editTime": {
      const done = actOnTime(world, action, refuse);
      const verb = action.kind === "startTimer" || action.kind === "addTime" ? "create" : "update";
      return { id: done.id, label: label("timeEntry", nameOf(world, { kind: "task", id: done.taskId }), verb), world: done.world };
    }
    // The agent knows what it suggested.
    case "approve":
    case "reject":
    case "restore":
    case "emptyTrash":
      return { id: null, label: label("task", "", action.kind === "restore" ? "restore" : "purge"), world };
  }
}

const tagName = (typed: string) => typed.replace(/^#/, "").trim().replace(/\s+/g, "-");

const cleanTags = (edits: DocEdit[]) => edits.map((edit) => (edit.set === "addTag" ? { ...edit, to: tagName(edit.to) } : edit));
const cleanDoc = <A extends Action>(action: A): A => (action.kind === "editDoc" ? { ...action, edits: cleanTags(action.edits) } : action);

/** Makes the tags that do not exist yet. */
function withTags(world: World, edits: (TaskEdit | ProjectEdit | DocEdit)[]): World {
  const { structure } = world;
  const names = edits.flatMap((edit) => (edit.set === "addTag" ? [tagName(edit.to)] : []));
  const fresh = names.filter((name) => !structure.tags.some((tag) => tag.name.toLowerCase() === name.toLowerCase()));
  if (fresh.length === 0) return world;
  const tags = [...structure.tags, ...fresh.map((name) => ({ id: nextId("tag"), name }))];
  return { ...world, structure: { ...structure, tags } };
}

/** Gives a task the nearest status its list has now. */
function fit(now: Structure, before: Structure, task: Task): Task {
  const wanted = before.statuses.find((status) => status.id === task.statusId);
  return { ...task, statusId: nearestStatus(statusesOf(now, task.listId), wanted)?.id ?? task.statusId };
}

function taskOfStep(world: World, id: string): string {
  return Object.entries(world.details).find(([, detail]) => detail.checklist.some((step) => step.id === id))?.[0] ?? "";
}

type Steps = World["details"][string]["checklist"];

function withSteps(world: World, taskId: string, update: (steps: Steps) => Steps): World {
  const detail = world.details[taskId];
  if (!detail) return world;
  const checklist = update(detail.checklist);
  return {
    ...world,
    details: { ...world.details, [taskId]: { ...detail, checklist } },
    tasks: world.tasks.map((task) =>
      task.id === taskId
        ? { ...task, checklistTotal: checklist.length, checklistDone: checklist.filter((step) => step.done).length }
        : task,
    ),
  };
}

export function nameOf(world: World, { kind, id }: ItemRef): string {
  const { structure, tasks, details, time, messages } = world;
  if (kind === "message") return firstLine(messages.find((message) => message.id === id)?.body ?? "");
  if (kind === "comment") return firstLine(commentIn(world, id)?.body ?? "");
  if (kind === "timeEntry") {
    const taskId = time.find((entry) => entry.id === id)?.taskId;
    return tasks.find((task) => task.id === taskId)?.title ?? "";
  }
  if (kind === "task") return tasks.find((task) => task.id === id)?.title ?? "";
  if (kind === "checklistItem") {
    return Object.values(details).flatMap((detail) => detail.checklist).find((step) => step.id === id)?.text ?? "";
  }
  const named = [...listsOf(structure).flatMap((key) => structure[key] as { id: string; name?: string | null; title?: string }[]), ...structure.fields.flatMap((field) => field.options)];
  const found = named.find((item) => item.id === id);
  if (!found) return "";
  return ("title" in found ? found.title : found.name) ?? "";
}

export function placeOf(world: World, { kind, id }: ItemRef): string {
  const { structure, tasks } = world;
  if (kind === "comment") return tasks.find((task) => task.id === commentIn(world, id)?.taskId)?.title ?? "";
  const task = kind === "task" ? tasks.find((candidate) => candidate.id === id) : undefined;
  const list = structure.lists.find((candidate) => candidate.id === (task?.listId ?? id));
  const space = structure.spaces.find(
    (candidate) => candidate.id === (list?.spaceId ?? structure.folders.find((folder) => folder.id === id)?.spaceId),
  );
  return [space?.name, task && list?.name].filter(Boolean).join(" / ");
}

/** Puts back everything that is in `from` and no longer in `world`. */
export function bringBack(world: World, from: World): World {
  const merge = <T extends { id: string }>(now: T[], then: T[]) => [...now, ...then.filter((item) => !now.some(({ id }) => id === item.id))];
  const structure = { ...world.structure };
  for (const key of listsOf(structure)) {
    Object.assign(structure, { [key]: merge<{ id: string }>(structure[key], from.structure[key]) });
  }
  for (const key of ["spaces", "folders", "lists", "statuses", "fields", "docs"] as const) structure[key].sort(bySortKey);
  const all = { ...world, structure, tasks: merge(world.tasks, from.tasks), details: { ...from.details, ...world.details }, texts: { ...from.texts, ...world.texts } };
  const messages = merge(world.messages, from.messages);
  if (messages.length > world.messages.length) all.messages = messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const comments = from.timeline.filter(({ what }) => what.kind === "comment");
  const timeline = merge(world.timeline, comments);
  if (timeline.length > world.timeline.length) all.timeline = timeline.sort((a, b) => a.at.localeCompare(b.at));
  // A timer that was deleted comes back stopped.
  const ended = from.time.map((entry) => ({ ...entry, endedAt: entry.endedAt ?? new Date().toISOString() }));
  return withTime(all, merge(world.time, ended).sort((a, b) => b.startedAt.localeCompare(a.startedAt)));
}

const listsOf = (structure: Structure) => (Object.keys(structure) as (keyof Structure)[]).filter((key) => key !== "timer");
