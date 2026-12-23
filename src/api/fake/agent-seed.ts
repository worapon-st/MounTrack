import { addDays, todayKey } from "@/lib/calendar";
import type { AgentRun, AiConversation, ItemRef } from "../types.gen";
import { basedOn, everything, versionOf, type AgentSeed, type Move, type Suggested } from "./agent";
import { moment, nextId, type World } from "./build";

export const nothingAsked = (): AgentSeed => ({ conversations: [], runs: [], suggestions: [] });

type Told = { text: string; here?: ItemRef; moves: Move[]; answer?: string; at: string; seconds: number; more?: Partial<AgentRun> };

function seeder(world: World) {
  const seed = nothingAsked();
  return {
    seed,
    asked({ text, here, moves, answer = "", at, seconds, more }: Told, of?: AiConversation): AiConversation {
      const createdAt = moment(0, at);
      const conversation = of ?? { id: nextId("conversation"), title: text, scope: everything, plain: false, updatedAt: createdAt };
      if (!of) seed.conversations.push(conversation);
      const run: AgentRun = {
        id: nextId("run"),
        conversation: conversation.id,
        state: "done",
        request: text,
        answer,
        problem: null,
        noTools: false,
        place: "local",
        model: "qwen3:8b",
        here: here ?? null,
        steps: moves.map(({ tool, about, items = [] }) => ({ id: nextId("move"), tool, about, items, problem: null, at: createdAt })),
        workedMs: seconds * 1000,
        runningSince: null,
        maxSteps: 25,
        createdAt,
        updatedAt: createdAt,
        ...more,
      };
      seed.runs.push(run);
      moves.forEach(({ wants }, index) => {
        if (!wants) return;
        const item = basedOn(wants.action);
        const read = moves.slice(0, index).filter(({ tool }) => tool?.startsWith("get_"));
        const suggested: Suggested = {
          ...wants,
          id: nextId("suggestion"),
          run: run.id,
          conversation: conversation.id,
          sources: read.flatMap(({ items = [] }) => items),
          createdAt,
          versions: item ? [versionOf(world, item) ?? ""] : [],
        };
        seed.suggestions.push(suggested);
      });
      return conversation;
    },
  };
}

/** What the agent did in the pictures of reference/mockups. */
export function pictured(world: World): AgentSeed {
  const make = seeder(world);
  const task = (title: string) => world.tasks.find((known) => known.title === title)?.id ?? "";
  const doc = (title: string) => world.structure.docs.find((known) => known.title === title)?.id ?? "";
  const list = (name: string) => world.structure.lists.find((known) => known.name === name)?.id ?? "";
  const day = (offset: number) => addDays(todayKey(), offset);
  const [migrations, dragging, editor, exporting] = ["Write SQLite migrations", "Drag and drop on the board", "Choose the doc editor", "Export docs to Markdown"].map(task) as [string, string, string, string];
  const [model, backup] = ["Data model", "Backup guide"].map(doc) as [string, string];
  const project = list("ProjTracker");

  const move = (id: string, title: string): Move => ({
    tool: "update_task",
    about: title,
    wants: { title, reason: "That day has 3 free hours. Both tasks fit.", action: { kind: "editTasks", ids: [id], edits: [{ set: "due", to: day(3) }] } },
  });
  make.asked({
    text: "Move my overdue tasks to a day that has room.",
    moves: [
      { tool: "list_tasks", about: "", items: [dragging, editor].map((id) => ({ kind: "task", id })) },
      move(dragging, "Drag and drop on the board"),
      move(editor, "Choose the doc editor"),
    ],
    answer: "That day has 3 free hours, so both overdue tasks fit there.",
    at: "00:04",
    seconds: 9,
  });

  const subtask = (title: string): Move => ({
    tool: "create_task",
    about: title,
    wants: { title, reason: "Data model lists steps that this task is missing.", action: { kind: "createTask", listId: project, parentId: migrations, title, edits: [] } },
  });
  make.asked({
    text: "What is missing from this task?",
    here: { kind: "task", id: migrations },
    moves: [
      { tool: "get_task", about: "Write SQLite migrations", items: [{ kind: "task", id: migrations }] },
      { tool: "get_doc", about: "Data model", items: [{ kind: "doc", id: model }] },
      { tool: "search", about: "migration", items: [migrations, exporting].map((id) => ({ kind: "task", id })) },
      subtask("Index due dates"),
      subtask("Test on a copy of the database"),
      subtask("Back up before each migration"),
    ],
    answer: "Three things in **Data model** have no subtask yet: an index for due dates, a test on a copy, and a backup before each migration.",
    at: "00:05",
    seconds: 12,
  });

  const idea = world.messages.find(({ body }) => body.startsWith("Idea:"))?.id ?? "";
  make.asked({
    text: "Read my docs and notes, and tell me what I forgot.",
    moves: [
      { tool: "get_doc", about: "Backup guide", items: [{ kind: "doc", id: backup }] },
      {
        tool: "append_to_doc",
        about: "Data model",
        wants: {
          title: "Data model",
          reason: "The guide says so, and the rules do not.",
          action: { kind: "appendToDoc", id: model, text: "Back up the database before each migration. If a migration fails, restore the backup and show what went wrong." },
        },
      },
      {
        tool: "append_to_doc",
        about: "Backup guide",
        wants: { title: "Backup guide", reason: "A migration makes the backup that this guide restores.", action: { kind: "appendToDoc", id: backup, text: `Each migration makes a backup first, see [[task:${migrations}|Write SQLite migrations]].` } },
      },
      {
        tool: "create_task",
        about: "Test restoring a backup",
        wants: {
          title: "Test restoring a backup",
          reason: "No task tries a restore yet.",
          action: { kind: "createTask", listId: project, parentId: null, title: "Test restoring a backup", edits: [{ set: "priority", to: "normal" }, { set: "start", to: day(7) }, { set: "due", to: day(8) }] },
        },
      },
      {
        tool: "create_task",
        about: "Make a weekly review page",
        wants: { title: "Make a weekly review page", reason: "The note is an idea for the app.", action: { kind: "messageToTask", id: idea, listId: project, title: "Make a weekly review page", edits: [] } },
      },
    ],
    answer: "Four things are written down in one place and missing in another.",
    at: "00:06",
    seconds: 32,
  });

  const guide = task("เขียนคู่มือการสำรองข้อมูล");
  make.asked({
    text: "Draft Backup guide",
    here: { kind: "task", id: guide },
    moves: [
      { tool: "get_task", about: "เขียนคู่มือการสำรองข้อมูล", items: [{ kind: "task", id: guide }] },
      { tool: "get_doc", about: "Backup guide", items: [{ kind: "doc", id: backup }] },
    ],
    at: "00:07",
    seconds: 14,
    more: { state: "running", runningSince: new Date().toISOString() },
  });
  return make.seed;
}

/** What it looks like after the app was closed in the middle, and with one that I changed since. */
export function leftOver(world: World): AgentSeed {
  const seed = pictured(world);
  const run = seed.runs.at(-1);
  if (run) Object.assign(run, { state: "stopped", runningSince: null, problem: "The app was closed before this was finished." });
  const old = seed.suggestions[0];
  if (old) old.versions = [];
  return seed;
}
