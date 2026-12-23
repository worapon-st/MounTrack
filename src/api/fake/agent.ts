import { addDays, todayKey } from "@/lib/calendar";
import type { Action, AgentRun, AgentStep, AiConversation, AiEvent, AiRequest, AiScope, ItemRef, RunOrder, RunQuery, Settings, Suggestion, SuggestionQuery } from "../types.gen";
import { act, nameOf, type Outcome } from "./act";
import { nextId, type World } from "./build";

/** A model that always says the same. What it suggests is as real as from any other. */
export interface AgentSeed {
  conversations: AiConversation[];
  runs: AgentRun[];
  suggestions: Suggested[];
}

/** What the agent wants, and what the item was when it did. */
export type Suggested = Pick<Suggestion, "id" | "run" | "conversation" | "title" | "reason" | "action" | "sources" | "createdAt"> & { versions: string[] };

type Wanted = Pick<Suggestion, "title" | "reason" | "action">;
/** One thing it does: it looks at something, or it suggests something. */
export type Move = Pick<AgentStep, "tool" | "about"> & { items?: ItemRef[]; wants?: Wanted };

interface Host {
  world: () => World;
  settings: () => Settings;
  refuse: (message: string) => never;
  noTools: boolean;
  offline: boolean;
}

export const everything: AiScope = { items: [], projects: true, docs: true, notes: true };
const PAUSE = 220;
const now = () => new Date().toISOString();

/** What a suggestion changes. One that makes something new has nothing yet. */
export function basedOn(action: Action): ItemRef | null {
  switch (action.kind) {
    case "editTasks":
      return { kind: "task", id: action.ids[0] ?? "" };
    case "appendToDoc":
      return { kind: "doc", id: action.id };
    case "messageToDoc":
      return { kind: "doc", id: action.docId };
    case "messageToTask":
      return { kind: "message", id: action.id };
    default:
      return null;
  }
}

/** Two of these are the same when nothing about the item changed. */
export function versionOf(world: World, { kind, id }: ItemRef): string | null {
  if (kind === "task") {
    const task = world.tasks.find((known) => known.id === id);
    return task ? JSON.stringify([{ ...task, updatedAt: "", sortKey: "", trackedSeconds: 0 }, world.details[id]]) : null;
  }
  if (kind === "doc") {
    const doc = world.structure.docs.find((known) => known.id === id);
    return doc ? JSON.stringify([doc.title, world.texts[id]?.body]) : null;
  }
  const note = world.messages.find((known) => known.id === id);
  return note ? JSON.stringify(note) : null;
}

const words: Partial<Record<ItemRef["kind"], string>> = { task: "task", doc: "doc", message: "note" };

function outOfDate(world: World, { action, versions }: Suggested): string | null {
  const item = basedOn(action);
  if (!item) {
    if (action.kind === "createTask" && action.parentId && !world.tasks.some(({ id }) => id === action.parentId)) return "The task it belongs to is no longer here.";
    if (action.kind === "createTask" && !world.structure.lists.some(({ id }) => id === action.listId)) return "The list it belongs to is no longer here.";
    return null;
  }
  const version = versionOf(world, item);
  if (version === null) return `The ${words[item.kind]} is no longer here.`;
  return versions.includes(version) ? null : `You changed the ${words[item.kind]} after this was suggested.`;
}

export function createFakeAgent(host: Host, seed: AgentSeed) {
  const { conversations, runs, suggestions } = seed;
  const listeners = new Set<(event: AiEvent) => void>();
  const keys = new Set<string>();
  /** What each run still has to do. */
  const plans = new Map<string, { moves: Move[]; answer: string; at: number }>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tell = (event: AiEvent) => listeners.forEach((listener) => listener(event));
  const find = (id: string) => runs.find((run) => run.id === id) ?? host.refuse("That item is no longer here. It may be in Trash.");
  const model = () => host.settings().ai[host.settings().ai.place];

  function shown(saved: Suggested): Suggestion {
    const { versions, ...rest } = saved;
    const world = host.world();
    const decided = world.decided[saved.id];
    return {
      ...rest,
      item: decided?.item ?? basedOn(saved.action),
      state: decided?.state ?? "waiting",
      outOfDate: decided ? null : outOfDate(world, { ...rest, versions }),
    };
  }

  function change(run: AgentRun, patch: Partial<AgentRun>) {
    const worked = run.runningSince && patch.state && patch.state !== "running" ? Date.now() - Date.parse(run.runningSince) : 0;
    Object.assign(run, patch, { updatedAt: now(), workedMs: run.workedMs + worked });
    if (patch.state && patch.state !== "running") run.runningSince = null;
    tell({ kind: "run", id: run.id });
  }

  function next() {
    clearTimeout(timer);
    if (runs.some((run) => run.state === "running")) return;
    const run = runs.find((candidate) => candidate.state === "queued");
    if (!run) return;
    change(run, { state: "running", runningSince: now() });
    timer = setTimeout(() => step(run), PAUSE);
  }

  function end(run: AgentRun, patch: Partial<AgentRun>) {
    change(run, patch);
    next();
  }

  function step(run: AgentRun) {
    if (run.state !== "running") return;
    if (host.offline) return end(run, { state: "failed", problem: `${address(model().url)?.host ?? "The server"} does not answer. Start it, or check the address in Settings.` });
    const plain = conversations.find(({ id }) => id === run.conversation)?.plain ?? false;
    if (host.noTools && !plain) return end(run, { state: "failed", noTools: true, problem: `${run.model} cannot use tools, so it cannot look at your work.` });
    const plan = plans.get(run.id);
    const move = plan?.moves[plan.at];
    if (!plan) return end(run, { state: "done", answer: "Done." });
    if (!move) return speak(run, plan.answer, 0);
    if (run.steps.length >= run.maxSteps) return end(run, { state: "stopped", problem: `It reached the limit of ${run.maxSteps} steps.` });
    plan.at += 1;
    run.steps.push({ id: nextId("move"), tool: move.tool, about: move.about, items: move.items ?? [], problem: null, at: now() });
    if (move.wants) {
      const item = basedOn(move.wants.action);
      const saved: Suggested = {
        ...move.wants,
        id: nextId("suggestion"),
        run: run.id,
        conversation: run.conversation,
        sources: run.steps.flatMap(({ items }) => items),
        createdAt: now(),
        versions: item ? [versionOf(host.world(), item) ?? ""] : [],
      };
      suggestions.push(saved);
      tell({ kind: "suggested", id: saved.id });
    }
    change(run, {});
    timer = setTimeout(() => step(run), PAUSE);
  }

  function speak(run: AgentRun, answer: string, said: number) {
    if (run.state !== "running") return;
    if (said >= answer.length) return end(run, { state: "done", answer });
    tell({ kind: "text", id: run.id, text: answer.slice(0, said + 24) });
    timer = setTimeout(() => speak(run, answer, said + 24), 40);
  }

  return {
    conversations: () => conversations.filter(({ id }) => !host.world().gone.includes(id)).toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    runs: ({ conversation, limit }: RunQuery) => {
      const own = runs.filter((run) => (conversation === null || run.conversation === conversation) && !host.world().gone.includes(run.conversation));
      return own.filter((run, index) => index >= own.length - limit || ["queued", "running", "paused"].includes(run.state));
    },
    suggestions: (wanted: SuggestionQuery) =>
      suggestions
        .filter((saved) => !host.world().gone.includes(saved.conversation) && (wanted.kind === "waiting" ? !host.world().decided[saved.id] : wanted.of.includes(saved.run)))
        .map(shown),
    server: (place: "local" | "cloud", { url }: { url: string }) => {
      const at = address(url);
      const problem = !at ? "This is not an address. It starts with http:// or https://." : place === "local" && at.hostname !== "localhost" ? `${at.host} is not on this computer. Set it up as a cloud model.` : null;
      return { host: problem ? "" : (at?.host ?? ""), problem, hasKey: keys.has(at?.origin ?? "") };
    },
    saveKey: (url: string, key: string) => void (key ? keys.add(address(url)?.origin ?? "") : keys.delete(address(url)?.origin ?? "")),
    models: () => (host.offline ? host.refuse("localhost:11434 does not answer. Start it, or check the address in Settings.") : ["gemma3:4b", "llama3.2:3b", "qwen3:8b"]),
    ask: (request: AiRequest) => {
      const text = request.text.trim() || host.refuse("Write what the agent should do.");
      if (!model().model.trim()) host.refuse("Choose a model in Settings first.");
      const known = conversations.find(({ id }) => id === request.conversation);
      const conversation = known ?? { id: nextId("conversation"), title: (text.split("\n")[0] ?? "").slice(0, 80), scope: request.scope, plain: request.plain, updatedAt: now() };
      if (!known) conversations.push(conversation);
      Object.assign(conversation, { scope: request.scope, plain: request.plain, updatedAt: now() });
      const run: AgentRun = {
        id: nextId("run"),
        conversation: conversation.id,
        state: "queued",
        request: text,
        answer: "",
        problem: null,
        noTools: false,
        place: host.settings().ai.place,
        model: model().model,
        here: request.here,
        steps: [],
        workedMs: 0,
        runningSince: null,
        maxSteps: host.settings().ai.maxSteps,
        createdAt: now(),
        updatedAt: now(),
      };
      runs.push(run);
      plans.set(run.id, { at: 0, ...plan(host.world(), request) });
      next();
      return run;
    },
    steer: (id: string, order: RunOrder) => {
      const run = find(id);
      const open = ["queued", "running", "paused"].includes(run.state);
      if (order === "stop" && open) change(run, { state: "stopped" });
      if (order === "pause" && run.state !== "paused" && open) change(run, { state: "paused" });
      if (order === "continue" && ["paused", "stopped", "failed"].includes(run.state)) change(run, { state: "queued", problem: null, noTools: false });
      next();
      return run;
    },
    onEvent: (listener: (event: AiEvent) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** What the service does with Approve and Reject. */
    decide: (ids: string[], approve: boolean): { outcome: Outcome; skipped: number } => {
      let world = host.world();
      let skipped = 0;
      let problem: string | null = null;
      let label: Outcome["label"] | null = null;
      for (const saved of suggestions.filter(({ id }) => ids.includes(id) && !world.decided[id])) {
        const item = basedOn(saved.action);
        if (!approve) {
          world = { ...world, decided: { ...world.decided, [saved.id]: { state: "rejected", item } } };
          label = { action: "update", kind: "suggestion", name: saved.title, count: ids.length };
          continue;
        }
        const why = outOfDate(world, saved);
        if (why) {
          skipped += 1;
          problem ??= why;
          continue;
        }
        const others = suggestions.filter((other) => other !== saved && !world.decided[other.id] && item && basedOn(other.action)?.id === item.id && !outOfDate(world, other));
        const done = act(world, saved.action);
        const made: ItemRef | null = done.id ? { kind: saved.action.kind === "createDoc" ? "doc" : "task", id: done.id } : item;
        world = { ...done.world, decided: { ...done.world.decided, [saved.id]: { state: "approved", item: made } } };
        const version = item && versionOf(world, item);
        if (version) others.forEach((other) => other.versions.push(version));
        label = { ...done.label, name: label?.name ?? done.label.name, count: (label?.count ?? 0) + 1 };
      }
      if (!label) return host.refuse(problem ?? "That item is no longer here. It may be in Trash.");
      return { outcome: { world, id: null, label }, skipped };
    },
    titleOf: (id: string) => conversations.find((known) => known.id === id)?.title,
    stopIn: (conversation: string) => {
      for (const run of runs) if (run.conversation === conversation && ["queued", "running", "paused"].includes(run.state)) change(run, { state: "stopped" });
      next();
    },
  };
}

function address(url: string): URL | null {
  try {
    const at = new URL(url);
    return at.protocol.startsWith("http") ? at : null;
  } catch {
    return null;
  }
}

/** What it does with a request. A word in it decides. */
function plan(world: World, { text, here, plain, scope }: AiRequest): { moves: Move[]; answer: string } {
  if (plain) return { moves: [], answer: "I can only talk here, so I do not see your tasks or docs. Paste what I should know." };
  const closed = new Set(world.structure.statuses.filter(({ category }) => category === "done" || category === "cancelled").map(({ id }) => id));
  const inside = (task: { id: string; listId: string }) => scope.projects || scope.items.some(({ id }) => id === task.id || id === task.listId);
  const seen = world.tasks.filter((task) => !closed.has(task.statusId) && inside(task));
  const look: Move = { tool: "list_tasks", about: "", items: seen.slice(0, 4).map(({ id }) => ({ kind: "task", id })) };
  if (/forever|slowly/i.test(text)) return { moves: Array.from({ length: 400 }, () => look), answer: "" };
  if (/overdue/i.test(text)) {
    const late = seen.filter(({ dueDate }) => dueDate && dueDate < todayKey());
    const to = addDays(todayKey(), 3);
    return {
      moves: [
        { ...look, items: late.map(({ id }) => ({ kind: "task", id })) },
        ...late.map(({ id, title }): Move => ({
          tool: "update_task",
          about: title,
          wants: { title, reason: "That day has 3 free hours.", action: { kind: "editTasks", ids: [id], edits: [{ set: "due", to }] } },
        })),
      ],
      answer: `That day has **3 free hours**, so ${late.length === 1 ? "the overdue task fits" : `all ${late.length} overdue tasks fit`} there.`,
    };
  }
  if (here?.kind === "task") {
    const task = world.tasks.find(({ id }) => id === here.id);
    const add = (title: string): Move => ({
      tool: "create_task",
      about: title,
      wants: { title, reason: "This step is missing.", action: { kind: "createTask", listId: task?.listId ?? "", parentId: here.id, title, edits: [] } },
    });
    return { moves: [{ tool: "get_task", about: task?.title ?? "", items: [here] }, add("Try it on a copy"), add("Write down what changed")], answer: "Two steps are missing: a try on a copy, and a note of what changed." };
  }
  if (here?.kind === "doc") {
    const title = nameOf(world, here);
    return {
      moves: [
        { tool: "get_doc", about: title, items: [here] },
        { tool: "append_to_doc", about: title, wants: { title, reason: "It sums up the rules above.", action: { kind: "appendToDoc", id: here.id, text: "## In short\n\nKeep a copy, and try the change on it first." } } },
      ],
      answer: "I wrote a short summary for the end of the doc.",
    };
  }
  return { moves: [look], answer: `You have ${seen.length} open ${seen.length === 1 ? "task" : "tasks"} here.\n\n- The first is **${seen[0]?.title ?? "none"}**` };
}
