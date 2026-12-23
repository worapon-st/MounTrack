import type { Doc, DocVersion, Field, Folder, Happened, List, Message, Priority, ProgressDay, Project, Space, Structure, Suggestion, Task, TaskDetail, TimeEntry } from "../types.gen";
import { hashtagsIn } from "@/lib/hashtags";
import { statusesOf } from "../predict";
import type { Told } from "./timeline";

/** Everything the fake remembers. It is never changed in place, so Undo can keep old ones. */
export interface World {
  structure: Structure;
  tasks: Task[];
  details: Record<string, Omit<TaskDetail, "time">>;
  /** What is in each doc. */
  texts: Record<string, { body: string; updatedAt: string; versions: DocVersion[] }>;
  /** Which task came after a repeating one. */
  later: Record<string, string>;
  /** The newest first. */
  time: TimeEntry[];
  /** The oldest first. */
  messages: Message[];
  /** Of all tasks together, the oldest first. */
  timeline: Told[];
  /** How far a list was on days before today. */
  past: (ProgressDay & { listId: string })[];
  /** What became of the suggestions I decided about. */
  decided: Record<string, Pick<Suggestion, "state" | "item">>;
  /** Conversations in Trash. */
  gone: string[];
}

export const emptyWorld: World = {
  structure: { spaces: [], folders: [], lists: [], statuses: [], tags: [], fields: [], resources: [], views: [], docs: [], timer: null },
  tasks: [],
  details: {},
  texts: {},
  later: {},
  time: [],
  messages: [],
  timeline: [],
  past: [],
  decided: {},
  gone: [],
};

let made = 0;
export const nextId = (kind: string) => `${kind}-${++made}`;
export const nextKey = () => `a${String(++made).padStart(6, "0")}`;

export const plainProject: Project = {
  summary: "",
  description: "",
  status: null,
  priority: "none",
  startDate: null,
  dueDate: null,
  tags: [],
};

const defaults = [
  ["To do", "notStarted"],
  ["In progress", "active"],
  ["Review", "active"],
  ["Done", "done"],
] as const;

export function moment(daysAgo: number, time: string): string {
  const at = new Date();
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  at.setDate(at.getDate() - daysAgo);
  at.setHours(hour, minute, 0, 0);
  return at.toISOString();
}

/** Fills a world step by step, for the scenarios. */
export function builder(world: World) {
  const { structure } = world;
  const at = new Date().toISOString();
  return {
    space(name: string): Space {
      const space = { id: nextId("space"), name, sortKey: nextKey(), createdAt: at };
      structure.spaces.push(space);
      for (const [status, category] of defaults) {
        structure.statuses.push({ id: nextId("status"), spaceId: space.id, listId: null, name: status, category, sortKey: nextKey() });
      }
      return space;
    },
    folder(space: Space, name: string): Folder {
      const folder = { id: nextId("folder"), spaceId: space.id, name, sortKey: nextKey(), project: plainProject };
      structure.folders.push(folder);
      return folder;
    },
    list(space: Space, folder: Folder | null, name: string, project: Partial<Project> = {}): List {
      const list = {
        id: nextId("list"),
        spaceId: space.id,
        folderId: folder?.id ?? null,
        name,
        sortKey: nextKey(),
        project: { ...plainProject, ...project },
      };
      structure.lists.push(list);
      return list;
    },
    tag(name: string): string {
      const known = structure.tags.find((tag) => tag.name === name);
      if (known) return known.id;
      const tag = { id: nextId("tag"), name };
      structure.tags.push(tag);
      return tag.id;
    },
    field(space: Space, name: string, type: Field["type"], options: string[] = []): Field {
      const field: Field = {
        id: nextId("field"),
        spaceId: space.id,
        listId: null,
        name,
        type,
        options: options.map((option) => ({ id: nextId("option"), name: option, sortKey: nextKey() })),
        sortKey: nextKey(),
      };
      structure.fields.push(field);
      return field;
    },
    /** `status` is a position in the list's statuses. */
    task(list: List, title: string, status = 0, more: Partial<Task> & { description?: string } = {}): Task {
      const { description = "", ...rest } = more;
      const task: Task = {
        id: nextId("task"),
        listId: list.id,
        parentId: null,
        title,
        statusId: statusesOf(structure, list.id)[status]?.id ?? "",
        priority: "none" satisfies Priority,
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
        ...rest,
      };
      world.tasks.push(task);
      world.timeline.push({ id: nextId("line"), taskId: task.id, at: task.createdAt, byAi: false, what: { kind: "task", action: "create" } });
      world.details[task.id] = { description, checklist: [] };
      return task;
    },
    doc(title: string, body = "", parent: Doc | null = null, tags: string[] = []): Doc {
      const doc: Doc = { id: nextId("doc"), parentId: parent?.id ?? null, title, sortKey: nextKey(), tags };
      structure.docs.push(doc);
      world.texts[doc.id] = { body, updatedAt: at, versions: [] };
      return doc;
    },
    /** Work that ended so many minutes ago, or the timer when that is null. */
    time(task: Task, minutes: number, endedAgo: number | null) {
      const at = (ago: number) => new Date(Date.now() - ago * 60_000).toISOString();
      const entry = { id: nextId("time"), taskId: task.id, startedAt: at(minutes + (endedAgo ?? 0)), endedAt: endedAgo === null ? null : at(endedAgo) };
      world.time.push(entry);
      world.time.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      if (entry.endedAt) task.trackedSeconds += minutes * 60;
      else structure.timer = entry;
    },
    /** A note from so many days ago, at a time of day. */
    note(body: string, daysAgo: number, time: string, became: { taskId?: string; docId?: string } = {}): Message {
      const tags = hashtagsIn(body).map((name) => this.tag(name));
      const message = { id: nextId("message"), body, tags, taskId: null, docId: null, createdAt: moment(daysAgo, time), ...became };
      world.messages.push(message);
      return message;
    },
    /** Something in the activity of a task, so many days ago at a time of day. */
    told(task: Task, what: Happened, daysAgo: number, time: string, byAi = false) {
      world.timeline.push({ id: nextId("line"), taskId: task.id, at: moment(daysAgo, time), byAi, what });
      world.timeline.sort((a, b) => a.at.localeCompare(b.at));
    },
    step(task: Task, text: string, done: boolean) {
      world.details[task.id]?.checklist.push({ id: nextId("step"), text, done, sortKey: nextKey() });
      task.checklistTotal += 1;
      if (done) task.checklistDone += 1;
    },
  };
}
