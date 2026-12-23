import { addDays, todayKey } from "@/lib/calendar";
import type { Happened, Priority, ViewConfig } from "../types.gen";
import { nothingAsked, leftOver, pictured } from "./agent-seed";
import type { AgentSeed } from "./agent";
import { builder, emptyWorld, moment, nextId, nextKey, type World } from "./build";

export interface Scenario {
  world?: (world: World) => void;
  delay?: number;
  failLoad?: boolean;
  failWrite?: boolean;
  failSave?: boolean;
  keyTaken?: boolean;
  /** What was asked before. */
  agent?: (world: World) => AgentSeed;
  /** No model is chosen yet. */
  noModel?: boolean;
  noTools?: boolean;
  offline?: boolean;
}

const day = (offset: number) => addDays(todayKey(), offset);

/** The project in reference/mockups, so the pictures can be compared. */
function demo(world: World) {
  const make = builder(world);
  const personal = make.space("Personal");
  const side = make.folder(personal, "Side projects");
  const [database, ux, docs] = ["database", "ux", "docs"].map(make.tag) as [string, string, string];
  const list = make.list(personal, side, "ProjTracker", {
    summary: "A local-first workspace for tasks, docs and notes, for one person.",
    description:
      "Everything stays on this computer. Tasks come first, then docs and links, then calendar and time, then the agent.\n\nA phase is finished when I have used it for real work and its checks pass.",
    status: "active",
    priority: "high",
    startDate: day(-8),
    dueDate: day(12),
    tags: [database],
  });
  const bench = make.list(personal, side, "Electronics bench");
  const reading = make.list(personal, null, "Reading list");
  const home = make.space("Home");
  const chores = make.list(home, null, "Chores");
  const effort = make.field(personal, "Effort", "select", ["Small", "Medium", "Large"]);
  make.field(personal, "Source", "url");

  const palette = make.task(list, "Design the command palette", 0, {
    priority: "high",
    startDate: day(2),
    dueDate: day(3),
    estimateMinutes: 120,
    tags: [ux],
    fields: { [effort.id]: [effort.options[1]?.id ?? ""] },
  });
  const guide = make.task(list, "เขียนคู่มือการสำรองข้อมูล", 0, { priority: "normal", startDate: day(4), dueDate: day(6), estimateMinutes: 60, tags: [docs] });
  const exporting = make.task(list, "Export docs to Markdown", 0, { priority: "low", startDate: day(7), dueDate: day(9), estimateMinutes: 180 });
  const migrations = make.task(list, "Write SQLite migrations", 1, {
    createdAt: moment(3, "09:12"),
    priority: "urgent",
    startDate: day(-2),
    dueDate: day(0),
    estimateMinutes: 240,
    tags: [database],
    fields: { [effort.id]: [effort.options[2]?.id ?? ""] },
    description: "Follow the tables in Data model. Never edit a migration that is already committed.",
  });
  for (const [title, status] of [["Spaces, folders and lists", 3], ["Tasks and statuses", 3], ["Custom field values", 0], ["Activity log", 0]] as const) {
    make.task(list, title, status, { parentId: migrations.id });
  }
  const say = (body: string) => ({ kind: "comment", body, edited: false }) as const;
  make.told(migrations, { kind: "subtask", title: "Spaces, folders and lists", action: "create", done: false }, 3, "09:15");
  make.told(migrations, { kind: "status", from: "To do", to: "In progress", category: "active" }, 2, "10:02");
  make.told(migrations, { kind: "due", from: day(1), to: day(0) }, 2, "10:04");
  make.told(migrations, say("Use typed columns for field values so filters stay fast."), 1, "20:31");
  make.told(migrations, { kind: "subtask", title: "Activity log", action: "create", done: false }, 1, "21:02", true);
  make.told(migrations, { kind: "subtask", title: "Tasks and statuses", action: "update", done: true }, 1, "22:20");
  make.told(migrations, { ...say("The copy of the database is ready:\n- [x] 10,000 tasks\n- [ ] an old version, see [the guide](https://www.sqlite.org/lang_altertable.html)"), edited: true }, 0, "00:01");
  make.told(migrations, { kind: "timerStarted" }, 0, "00:02");
  const dragging = make.task(list, "Drag and drop on the board", 1, { priority: "high", startDate: day(-2), dueDate: day(-1), estimateMinutes: 480, tags: [ux] });
  const editor = make.task(list, "Choose the doc editor", 2, { priority: "normal", startDate: day(-5), dueDate: day(-4), estimateMinutes: 120 });
  const setup = make.task(list, "Set up the Tauri project", 3, { priority: "high", startDate: day(-6), dueDate: day(-5) });
  const spec = make.task(list, "Write the product spec", 3, { priority: "normal", startDate: day(-8), dueDate: day(-7) });
  setup.blockedBy = [spec.id];
  exporting.blockedBy = [editor.id];
  palette.blockedBy = [migrations.id];

  for (const [ago, scope, started, completed] of [[8, 3, 1, 0], [7, 6, 1, 1], [6, 6, 2, 1], [5, 7, 3, 2], [2, 8, 5, 2]] as const) {
    world.past.push({ listId: list.id, day: day(-ago), scope, started, completed });
  }

  const solder = make.task(bench, "Solder the bench power supply", 1, { priority: "normal", dueDate: day(1) });
  make.step(solder, "Order the regulator", true);
  make.step(solder, "Check the polarity", false);
  make.task(reading, "The Design of Everyday Things");
  make.task(chores, "Water the plants", 0, {
    dueDate: day(2),
    dueTime: "18:00",
    repeat: { rule: { every: "day", interval: 3 }, date: day(2) },
  });

  // Together they are the bars in the picture of Today, with the timer at 42:18.
  const DAY = 1440;
  make.time(migrations, 90, 44);
  for (const [task, ago, minutes] of [[dragging, 1, 37], [dragging, 2, 126], [editor, 3, 4], [editor, 4, 59], [dragging, 5, 147], [spec, 6, 89]] as const) {
    make.time(task, minutes, ago * DAY + 30);
  }
  make.time(migrations, 42.3, null);

  const text = (id: string) => world.texts[id] ?? { body: "", updatedAt: "", versions: [] };
  const link = (to: { id: string; title: string }) => `[[${world.details[to.id] ? "task" : "doc"}:${to.id}|${to.title}]]`;
  const describe = (task: { id: string }, description: string) => {
    const detail = world.details[task.id];
    if (detail) detail.description = description;
  };
  const project = make.doc("ProjTracker");
  const model = make.doc("Data model", "", project, [database]);
  const backup = make.doc("Backup guide", "", project, [docs]);
  const notes = make.doc("Design notes", "", project, [ux]);
  const parts = make.doc("Electronics bench", "", null);
  const journal = make.doc("Journal", `Notes from each day.\n\nToday I settled the ${link(model)}.`);
  make.doc("Sensor wiring", "", parts, [make.tag("electronics")]);
  text(project.id).body = `The plan and the notes for the app. Start with ${link(model)}.`;
  text(model.id).body = `SQLite is the source of truth. Markdown is only for doc bodies and export. The first migration belongs to ${link(migrations)}.

## Rules

- IDs are UUIDv7, so links survive renaming.
- Delete moves an item to Trash.
- ค้นหาภาษาไทยได้ด้วย trigram index

\`\`\`sql
CREATE TABLE link (
  source_id TEXT NOT NULL,
  target_id TEXT
);
\`\`\``;
  text(model.id).versions = [
    { id: "version-2", until: new Date(Date.now() - 3_600_000).toISOString(), body: "SQLite is the source of truth.\n\n## Rules\n\n- IDs are UUIDv7." },
    { id: "version-1", until: new Date(Date.now() - 90_000_000).toISOString(), body: "SQLite is the source of truth." },
  ];
  text(backup.id).body = `Restore keeps IDs, see ${link(model)}.\n\n- [x] Copy the file first\n- [ ] Try ${link(guide)} on another computer`;
  text(notes.id).body = `## Palette\n\nThe rules for ${link(palette)} and ${link(dragging)}.\n\n| Part | Size |\n| - | -: |\n| Row | 34 |\n| Panel | 404 |\n\n![[list:${list.id}|ProjTracker]]`;
  describe(migrations, `Follow the tables in ${link(model)}. Never edit a migration that is already committed.`);
  describe(exporting, `Map IDs from ${link(model)} to file names, the way ${link(backup)} does it.`);
  describe(spec, `Summed up in ${link(journal)}.`);
  // The notes in the picture of Chat.
  const drive = make.task(chores, "Buy a backup SSD", 0, { dueDate: day(8) });
  make.note("Sketched the graph with **three depths**. The rest of it is in [the guide](https://v2.tauri.app).", 1, "21:36", { docId: notes.id });
  make.note("Idea: a weekly review page that lists everything finished this week #ux", 0, "00:01");
  make.note("ซื้อ SSD สำรองข้อมูลก่อนสิ้นปี #home", 0, "00:02", { taskId: drive.id });
  make.note("The migration test must use a copy of the database, never the real one:\n- [x] copy it\n- [ ] run `npm run seed` on the copy", 0, "00:03");
  world.structure.resources.push({
    id: "resource-1",
    item: { kind: "list", id: list.id },
    name: "Tauri guide",
    url: "https://v2.tauri.app",
    sortKey: "a0",
  });
}

/** The same project with a sorted board, and a list whose filter hides all of it. */
function views(world: World) {
  demo(world);
  const [sorted, filtered] = world.structure.lists;
  const save = (id: string, config: Partial<ViewConfig>) =>
    world.structure.views.push({
      id: nextId("view"),
      scope: { kind: "list", id },
      layout: "board",
      name: null,
      config: { filters: [], sort: null, group: "status", show: ["priority", "due"], ...config },
      sortKey: nextKey(),
    });
  save(sorted?.id ?? "", { sort: { by: "due", descending: false } });
  save(filtered?.id ?? "", { filters: [{ by: "priority", test: "is", values: ["urgent"] }] });
}

const LONG = "Everything about moving the old workshop into the new building, including the electrics, the benches and who has which key";
const THAI = "เขียนคู่มือการสำรองข้อมูลและกู้คืนน้ำหนักที่เปลี่ยนไป";

/** Long and Thai names, a list with many tasks, and every field filled in. */
function stress(world: World) {
  const make = builder(world);
  const first = make.space(LONG);
  make.space(THAI);
  for (let i = 3; i <= 40; i++) make.space(`Space ${i}`);
  const folder = make.folder(first, THAI);
  const list = make.list(first, folder, LONG, { summary: `${LONG}. ${THAI}`, description: `${LONG}\n\n${THAI}`, status: "active" });
  const many = make.list(first, null, "Many tasks");
  for (let i = 1; i <= 30; i++) make.list(first, i % 2 ? folder : null, `List ${i}`);
  const tags = [make.tag("a-very-long-tag-name-that-does-not-want-to-end"), make.tag("สวนหลังบ้าน"), ...["ux", "docs", "home"].map(make.tag)];
  const kinds = make.field(first, "Kind of work, with a long name", "multiSelect", ["Electrics", THAI, "Benches", "Keys"]);
  const cost = make.field(first, "Cost", "number");
  const checked = make.field(first, "Checked", "checkbox");
  const link = make.field(first, "Link", "url");
  const priorities: Priority[] = ["urgent", "high", "normal", "low", "none"];
  for (const [target, count] of [[list, 40], [many, 600]] as const) {
    let previous = "";
    for (let i = 0; i < count; i++) {
      const task = make.task(target, i % 7 === 0 ? LONG : i % 5 === 0 ? THAI : `Task ${i + 1}`, i % 4, {
        createdAt: moment(10, "08:00"),
        priority: priorities[i % 5] ?? "none",
        startDate: i % 3 === 0 ? day((i % 30) - 9) : null,
        dueDate: i % 4 === 3 ? null : day((i % 30) - 6),
        dueTime: i % 8 === 0 ? "17:30" : null,
        estimateMinutes: i % 6 === 0 ? 95 : null,
        repeat: i % 28 === 0 ? { rule: { every: "week", interval: 2, days: [0, 1, 2, 3, 4, 5] }, date: day((i % 30) - 6) } : null,
        tags: i % 7 === 0 ? tags : i % 2 ? tags.slice(2, 3) : [],
        fields: {
          ...(i % 3 === 0 && { [kinds.id]: kinds.options.slice(0, 1 + (i % 4)).map((option) => option.id) }),
          ...(i % 2 === 0 && { [cost.id]: i * 1250.5 }),
          ...(i % 4 === 0 && { [checked.id]: true }),
          ...(i % 9 === 0 && { [link.id]: "https://example.com/a/very/long/address/that/goes/on?and=on" }),
        },
        description: `${LONG}\n\n${THAI}`,
      });
      if (target === list && i % 4 === 2) {
        for (let n = 0; n < 200; n++) {
          const what: Happened =
            n % 5 === 0 ? { kind: "comment", body: n % 3 ? `Comment ${n}` : `${LONG}\n\n${THAI}`, edited: n % 2 === 0 } : { kind: "title", from: LONG, to: n % 2 ? THAI : `${LONG} ${n}` };
          make.told(task, what, 9 - Math.floor(n / 25), `${String(8 + Math.floor((n % 25) / 5)).padStart(2, "0")}:${10 + (n % 25)}`, n % 7 === 0);
        }
      }
      if (i % 5 === 1) task.blockedBy = [previous];
      previous = task.id;
      if (target === list) make.note(i % 7 === 0 ? `${LONG} #a-very-long-tag-name-that-does-not-want-to-end` : i % 5 === 0 ? `${THAI} #สวนหลังบ้าน` : `Note ${i + 1}`, 40 - i, "09:14", i % 4 === 0 ? { taskId: task.id } : {});
      if (i % 7 === 0) {
        for (let n = 1; n <= 12; n++) make.task(target, n % 3 ? `Subtask ${n}` : LONG, n % 4, { parentId: task.id });
        for (let n = 1; n <= 9; n++) make.step(task, n % 4 ? `Step ${n}` : THAI, n % 2 === 0);
      }
    }
  }
}

/** More notes than are shown at first. */
function notes(world: World) {
  demo(world);
  const make = builder(world);
  world.messages = [];
  for (let i = 1; i <= 260; i++) make.note(i % 9 === 0 ? `${LONG} ${i} #ux` : i % 5 === 0 ? `${THAI} ${i}` : i === 1 ? "The very first one" : `Note ${i}`, Math.floor((260 - i) / 20), `${String(8 + (i % 12)).padStart(2, "0")}:14`);
  world.messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** One doc with everything the editor knows, and a long title. */
function writing(world: World) {
  demo(world);
  const make = builder(world);
  const doc = make.doc(`${LONG} (${THAI})`);
  const text = world.texts[doc.id];
  if (text) {
    text.body = `# Heading 1\n\n## Heading 2\n\n### Heading 3\n\n${LONG}. **Bold**, *italic*, ~~gone~~, \`code\` and [a link](https://example.com).\n\n${THAI} **${THAI}** ${THAI}\n\n1. One\n2. Two\n   - Inside\n\n- [ ] ${LONG}\n- [x] Done\n\n> A quote\n\n---\n\n| ${THAI} | Name |\n| - | - |\n| ${LONG} | [[doc:gone\\|Was deleted]] |\n\n![A picture](https://example.com/a.png)`;
  }
}

function spaces(...names: string[]) {
  return (world: World) => names.forEach((name) => builder(world).space(name));
}

/** Starting data for UI tests, chosen with `?scenario=` in the address. */
const scenarios: Record<string, Scenario> = {
  empty: { noModel: true },
  space: { world: spaces("Personal") },
  demo: { world: demo },
  views: { world: views },
  writing: { world: writing },
  notes: { world: notes },
  stress: { world: stress },
  slow: { world: demo, delay: 900 },
  broken: { world: demo, failLoad: true },
  "refuse-create": { failWrite: true },
  "refuse-write": { world: demo, failWrite: true },
  agent: { world: demo, agent: pictured },
  "agent-left": { world: demo, agent: leftOver },
  "agent-no-model": { world: demo, noModel: true },
  "agent-no-tools": { world: demo, noTools: true },
  "agent-offline": { world: demo, offline: true },
  "key-taken": { world: demo, keyTaken: true },
  "refuse-save": { world: spaces("Personal"), failSave: true },
};

export function scenarioNamed(name: string): Scenario & { start: World; asked: AgentSeed } {
  const scenario = scenarios[name] ?? {};
  const start = structuredClone(emptyWorld);
  scenario.world?.(start);
  return { ...scenario, start, asked: scenario.agent?.(start) ?? nothingAsked() };
}
