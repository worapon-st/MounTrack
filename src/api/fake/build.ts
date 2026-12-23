import type { Doc, DocVersion, Field, Folder, List, Priority, Project, Space, Structure, Task, TaskDetail } from "../types.gen";
import { statusesOf } from "../predict";

/** Everything the fake remembers. It is never changed in place, so Undo can keep old ones. */
export interface World {
  structure: Structure;
  tasks: Task[];
  details: Record<string, TaskDetail>;
  /** What is in each doc. */
  texts: Record<string, { body: string; updatedAt: string; versions: DocVersion[] }>;
  /** Which task came after a repeating one. */
  later: Record<string, string>;
}

export const emptyWorld: World = {
  structure: { spaces: [], folders: [], lists: [], statuses: [], tags: [], fields: [], resources: [], views: [], docs: [] },
  tasks: [],
  details: {},
  texts: {},
  later: {},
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
        repeat: null,
        sortKey: nextKey(),
        createdAt: at,
        updatedAt: at,
        tags: [],
        fields: {},
        checklistDone: 0,
        checklistTotal: 0,
        ...rest,
      };
      world.tasks.push(task);
      world.details[task.id] = { description, checklist: [] };
      return task;
    },
    doc(title: string, body = "", parent: Doc | null = null, tags: string[] = []): Doc {
      const doc: Doc = { id: nextId("doc"), parentId: parent?.id ?? null, title, sortKey: nextKey(), tags };
      structure.docs.push(doc);
      world.texts[doc.id] = { body, updatedAt: at, versions: [] };
      return doc;
    },
    step(task: Task, text: string, done: boolean) {
      world.details[task.id]?.checklist.push({ id: nextId("step"), text, done, sortKey: nextKey() });
      task.checklistTotal += 1;
      if (done) task.checklistDone += 1;
    },
  };
}
