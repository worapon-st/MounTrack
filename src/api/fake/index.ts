import { todayKey } from "@/lib/calendar";
import type { Api } from "../contract";
import type { Action, Backup, BackupStatus, ChangeLine, Delta, ItemRef, OpenTabs, Settings, TabTarget } from "../types.gen";
import { createFakeAgent } from "./agent";
import { act, bringBack, nameOf, placeOf, type Deleted, type Outcome } from "./act";
import type { World } from "./build";
import { backlinksTo, linksIn, searchIn } from "./docs";
import { newest } from "./messages";
import { tell } from "./timeline";
import { scenarioNamed } from "./scenarios";

interface Moment {
  world: World;
  trash: Deleted[];
}
interface Step {
  before: Moment;
  after: Moment;
  label: Outcome["label"];
}

export function createFakeApi(name = "empty"): Api {
  const scenario = scenarioNamed(name);
  const { delay = 0, failWrite = false, failSave = false, noModel = false, noTools = false, offline = false } = scenario;
  let { failLoad = false, keyTaken = false } = scenario;
  let world = scenario.start;
  let trash: Deleted[] = [];
  let past: Step[] = [];
  let future: Step[] = [];
  const history: (ChangeLine & { listId: string })[] = [];
  const backups = fakeBackups(name);
  let open: OpenTabs = { tabs: [], active: 0 };
  let favourites: TabTarget[] = [];
  let settings: Settings = {
    theme: "dark",
    sidebarCollapsed: false,
    progressHidden: false,
    closed: [],
    lastView: {},
    captureKey: "Ctrl+Alt+KeyN",
    ai: {
      place: "local",
      local: { api: "openAi", url: "http://localhost:11434/v1", model: noModel ? "" : "qwen3:8b" },
      cloud: { api: "anthropic", url: "https://api.anthropic.com/v1", model: "" },
      maxSteps: 25,
      maxMinutes: 10,
    },
  };
  const agent = createFakeAgent({ world: () => world, settings: () => settings, refuse, noTools, offline }, scenario.asked);

  const answer = async <T>(value: () => T, fails = false): Promise<T> => {
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    if (fails) refuse();
    return structuredClone(value());
  };

  /** Moves to another world and says what is different. */
  function become(next: World, id: string | null = null): Delta {
    const before = new Map(world.tasks.map((task) => [task.id, task]));
    const after = new Set(next.tasks.map((task) => task.id));
    const tasks = next.tasks.filter((task) => before.get(task.id) !== task);
    const removed = [...before.keys()].filter((task) => !after.has(task));
    const structure = next.structure === world.structure ? null : next.structure;
    const docs = Object.keys(next.texts).filter((doc) => next.texts[doc] !== world.texts[doc]);
    const messages = next.messages !== world.messages;
    const agent = next.decided !== world.decided || next.gone !== world.gone;
    world = next;
    return { id, structure, tasks, removed, docs, messages, reload: false, agent, skipped: 0 };
  }

  function note(outcome: Outcome, byAi: boolean) {
    const { action, kind } = outcome.label;
    if (kind !== "task") return;
    for (const task of outcome.world.tasks) {
      const old = world.tasks.find((candidate) => candidate.id === task.id);
      if (old === task) continue;
      const status = old && old.statusId !== task.statusId ? outcome.world.structure.statuses.find((s) => s.id === task.statusId) : null;
      history.unshift({
        id: `change-${history.length}`,
        at: new Date().toISOString(),
        byAi,
        taskId: task.id,
        title: task.title,
        listId: task.listId,
        action,
        status: status ? { name: status.name, category: status.category } : null,
      });
    }
  }

  function restored(items: ItemRef[]): Outcome {
    const chosen = trash.filter((entry) => items.some((item) => item.id === entry.item.id));
    const [first] = chosen;
    const gone = world.gone.filter((id) => !items.some((item) => item.id === id));
    return {
      id: null,
      world: gone.length < world.gone.length ? { ...world, gone } : chosen.reduce((now, entry) => bringBack(now, entry.world), world),
      label: { action: "restore", kind: first?.item.kind ?? "task", name: first?.name ?? "", count: chosen.length },
    };
  }

  function forgotten(items: ItemRef[]): Outcome {
    items.forEach(({ id }) => agent.stopIn(id));
    return { id: null, world: { ...world, gone: [...world.gone, ...items.map(({ id }) => id)] }, label: { action: "delete", kind: "conversation", name: agent.titleOf(items[0]?.id ?? "") ?? "", count: items.length } };
  }

  function step(from: Step[], to: Step[], side: "before" | "after") {
    return answer(() => {
      const last = from.pop();
      if (!last) return null;
      to.push(last);
      trash = last[side].trash;
      return { ...last.label, delta: become(last[side].world) };
    }, failWrite);
  }

  return {
    load: {
      structure: () => answer(() => world.structure, failLoad),
      tasks: () => answer(() => world.tasks, failLoad),
      task: (id) => answer(() => ({ ...(world.details[id] ?? { description: "", checklist: [] }), time: world.time.filter((entry) => entry.taskId === id) }), failLoad),
      changes: ({ id }) =>
        answer(() => {
          const lists = new Set(world.structure.lists.filter((list) => list.id === id || list.folderId === id).map((list) => list.id));
          return history.filter((line) => lists.has(line.listId)).slice(0, 10);
        }),
      timeline: (task) => answer(() => world.timeline.filter(({ taskId }) => taskId === task).map(({ id, at, byAi, what }) => ({ id, at, byAi, what })), failLoad),
      progress: ({ id }) =>
        answer(() => {
          const lists = new Set(world.structure.lists.filter((list) => list.id === id || list.folderId === id).map((list) => list.id));
          const past = world.past.filter(({ listId }) => lists.has(listId)).map(({ day, scope, started, completed }) => ({ day, scope, started, completed }));
          const now = { day: todayKey(), scope: 0, started: 0, completed: 0 };
          for (const task of world.tasks) {
            const category = world.structure.statuses.find((status) => status.id === task.statusId)?.category;
            if (!lists.has(task.listId) || task.parentId !== null || category === "cancelled") continue;
            now.scope += 1;
            if (category !== "notStarted") now.started += 1;
            if (category === "done") now.completed += 1;
          }
          return now.scope > 0 || past.length > 0 ? [...past, now] : [];
        }, failLoad),
      trash: () => answer(() => trash.map(({ item, name, place, deletedAt }) => ({ item, name, place, deletedAt }))),
      doc: (id) =>
        answer(() => {
          const { body, updatedAt } = world.texts[id] ?? refuse("That doc is no longer here.");
          return { body, updatedAt };
        }, failLoad),
      versions: (id) => answer(() => world.texts[id]?.versions ?? []),
      backlinks: (item) => answer(() => backlinksTo(world, item)),
      links: () => answer(() => linksIn(world), failLoad),
      time: (from, to) =>
        answer(() => world.time.filter((entry) => entry.startedAt < to && (entry.endedAt === null || entry.endedAt > from)), failLoad),
      messages: (wanted) => answer(() => newest(world, wanted), failLoad),
    },
    search: (text) => answer(() => searchIn(world, text)),
    files: {
      export: () =>
        answer(() => ({ folder: "E:\\Notes\\Workbench export", docs: world.structure.docs.length, tasks: world.tasks.length }), failSave),
    },
    write: (action) =>
      answer(() => {
        if (action.kind === "emptyTrash") {
          trash = [];
          past = [];
          return become(world);
        }
        const before = { world, trash };
        const decided = action.kind === "approve" || action.kind === "reject" ? agent.decide(action.ids, action.kind === "approve") : null;
        const did = decided?.outcome ?? (action.kind === "restore" ? restored(action.items) : isTalk(action) ? forgotten(action.items) : act(world, action));
        const outcome = { ...did, world: tell(world, did.world, action.kind === "approve") };
        if (failWrite) refuse();
        if (action.kind === "restore") trash = trash.filter(({ item }) => !action.items.some(({ id }) => id === item.id));
        if (action.kind === "delete") {
          const deletedAt = new Date().toISOString();
          const entry = (item: ItemRef) => ({ item, name: agent.titleOf(item.id) ?? nameOf(world, item), place: placeOf(world, item), deletedAt, world });
          trash = [...action.items.map(entry), ...trash];
        }
        note(outcome, action.kind === "approve");
        if (action.kind !== "saveView") {
          past.push({ before, after: { world: outcome.world, trash }, label: outcome.label });
          future = [];
        }
        return { ...become(outcome.world, outcome.id), skipped: decided?.skipped ?? 0 };
      }),
    undo: () => step(past, future, "before"),
    redo: () => step(future, past, "after"),
    tabs: {
      load: () => answer(() => open, failLoad),
      save: (next) => answer(() => void (open = structuredClone(next)), failSave),
    },
    favourites: {
      load: () => answer(() => favourites, failLoad),
      save: (next) => answer(() => void (favourites = structuredClone(next)), failSave),
    },
    settings: {
      load: () => answer(() => settings, failLoad),
      save: (next) => answer(() => void (settings = structuredClone(next)), failSave),
    },
    capture: {
      problem: () => answer(() => (keyTaken ? "Another program already uses Ctrl + Alt + N. Choose other keys." : null)),
      changeKey: (to) =>
        answer(() => {
          if (to === "Ctrl+Alt+Space") refuse("Another program already uses Ctrl + Alt + Space. Choose other keys.");
          keyTaken = false;
        }),
      hide: () => answer(() => undefined),
      onWritten: () => () => undefined,
    },
    ai: {
      server: (place, model) => answer(() => agent.server(place, model)),
      saveKey: ({ url }, key) => answer(() => agent.saveKey(url, key)),
      models: () => answer(() => agent.models()),
      conversations: () => answer(() => agent.conversations()),
      runs: (wanted) => answer(() => agent.runs(wanted), failLoad),
      suggestions: (wanted) => answer(() => agent.suggestions(wanted), failLoad),
      ask: (request) => answer(() => agent.ask(request), failWrite),
      steer: (id, order) => answer(() => agent.steer(id, order), failWrite),
      onEvent: agent.onEvent,
    },
    backups: {
      status: () => answer(() => backups),
      make: () =>
        answer(() => {
          backups.backups.unshift(fakeBackup(new Date(), "automatic"));
          return backups;
        }, failSave),
      chooseFolder: () => answer(() => Object.assign(backups, { folder: "E:\\Backups", isDefaultFolder: false, problem: null })),
      useDefaultFolder: () => answer(() => Object.assign(backups, { folder: HOME, isDefaultFolder: true, problem: null })),
      chooseFile: () => answer(() => "E:\\Backups\\workbench.db"),
      restore: () => answer(() => void (failLoad = false), failSave),
    },
    openUrl: () => answer(() => undefined),
    window: {
      show: () => answer(() => undefined),
      minimize: () => answer(() => undefined),
      toggleMaximize: () => answer(() => undefined),
      close: () => answer(() => undefined),
      beforeClose: () => () => undefined,
    },
  };
}

const isTalk = (action: Action): action is Extract<Action, { kind: "delete" }> => action.kind === "delete" && action.items[0]?.kind === "conversation";

/** The real one rejects with a plain object too. */
function refuse(message = "The database refused the change. The disk is full."): never {
  throw { kind: "storage", message };
}

const HOME = "C:\\Users\\me\\AppData\\Roaming\\app.workbench.desktop\\backups";

function fakeBackup(at: Date, reason: Backup["reason"]): Backup {
  return { path: `${HOME}\\workbench-${at.toISOString()}-${reason}.db`, madeAt: at.toISOString(), reason, bytes: 1_840_000 };
}

function fakeBackups(scenario: string): BackupStatus {
  const at = (daysAgo: number, hour: number) => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour);
  };
  return {
    folder: HOME,
    isDefaultFolder: true,
    problem:
      scenario === "stress"
        ? "A backup could not be saved in E:\\Backups. The device is not ready. The copy was saved in the default folder instead."
        : null,
    backups: [
      fakeBackup(at(0, 0), "automatic"),
      fakeBackup(at(1, 8), "beforeUpdate"),
      fakeBackup(at(1, 8), "automatic"),
      fakeBackup(at(9, 21), "beforeRestore"),
    ],
  };
}
