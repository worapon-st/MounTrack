import type { SearchHit } from "@/api";
import { docsAround, isClosed, pathOf, type Workspace } from "@/features/data/workspace";
import type { AppCommand } from "@/features/shortcuts/commands";
import type { ItemTarget } from "@/features/tabs/targets";
import { best, ranker } from "@/lib/rank";

export type Entry =
  | { kind: "command"; command: AppCommand }
  | { kind: "item"; target: ItemTarget; title: string; place: string }
  /** Found in the text of an item. */
  | { kind: "text"; target: ItemTarget; title: string; text: string }
  | { kind: "note"; id: string; text: string };

export interface Section {
  heading: string;
  entries: Entry[];
}

const groups = ["Task", "Create", "Go to", "View"] as const;
const MOST = 8;

/** With nothing typed, what can be done here. Else the best of each kind, the best kind first, then what has it in its text. */
export function search(workspace: Workspace, commands: AppCommand[], query: string, hits: SearchHit[] = []): Section[] {
  const usable = commands.filter(
    (command) => command.id !== "find" && !command.keysOnly && (command.available?.() ?? true),
  );
  if (query.trim() === "") {
    return groups.map((heading) => ({
      heading,
      entries: usable.filter((command) => command.group === heading).map((command) => ({ kind: "command", command })),
    }));
  }

  const rank = ranker(query);
  const { spaces, folders, lists, docs, tags } = workspace.structure;
  const places: { target: ItemTarget; title: string }[] = [
    ...spaces.map(({ id, name }) => ({ target: { kind: "space", id } as const, title: name })),
    ...folders.map(({ id, name }) => ({ target: { kind: "folder", id } as const, title: name })),
    ...lists.map(({ id, name }) => ({ target: { kind: "list", id } as const, title: name })),
    ...tags.map(({ id, name }) => ({ target: { kind: "tag", id } as const, title: name })),
  ];
  const actions = best(usable, (command) => rank(command.title), MOST);
  const foundPlaces = best(places, ({ title }) => rank(title), MOST);
  // A finished task is found too, after the open ones that fit as well.
  const tasks = best(workspace.tasks, (task) => rank(task.title) * (isClosed(workspace, task) ? 0.9 : 1), MOST);
  const foundDocs = best(docs, ({ title }) => rank(title), MOST);
  const shown = new Set([...tasks, ...foundDocs].map(({ item }) => item.id));
  const notes = hits.filter(({ item }) => item.kind === "message");
  const inText = hits.filter(({ item, text }) => item.kind !== "message" && text !== "" && !shown.has(item.id));
  const around = (target: ItemTarget) =>
    pathOf(workspace, target)
      .slice(0, target.kind === "task" ? undefined : -1)
      .map((place) => place.name)
      .join(" / ");

  const byTitle = [
    { heading: "Actions", top: actions[0]?.score, entries: actions.map(({ item }): Entry => ({ kind: "command", command: item })) },
    {
      heading: "Places",
      top: foundPlaces[0]?.score,
      entries: foundPlaces.map(({ item }): Entry => ({ kind: "item", ...item, place: around(item.target) })),
    },
    {
      heading: "Tasks",
      top: tasks[0]?.score,
      entries: tasks.map(({ item: { id, title } }): Entry => {
        const target = { kind: "task", id } as const;
        return { kind: "item", target, title, place: around(target) };
      }),
    },
    {
      heading: "Docs",
      top: foundDocs[0]?.score,
      entries: foundDocs.map(({ item: { id, title } }): Entry => ({
        kind: "item",
        target: { kind: "doc", id },
        title,
        place: docsAround(workspace, id).map((doc) => doc.title).join(" / "),
      })),
    },
  ].sort((a, b) => (b.top ?? 0) - (a.top ?? 0));
  return [
    ...byTitle,
    { heading: "In the text", entries: inText.map(({ item, title, text }): Entry => ({ kind: "text", target: item as ItemTarget, title, text })) },
    { heading: "Notes", entries: notes.map(({ item, text }): Entry => ({ kind: "note", id: item.id, text })) },
  ];
}

/** The text cut at the words that were typed, which are at the odd places. */
export function cutAtWords(text: string, typed: string): string[] {
  const words = typed.split(/\s+/).filter(Boolean).toSorted((a, b) => b.length - a.length);
  const plain = words.map((word) => word.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"));
  return words.length === 0 ? [text] : text.split(new RegExp(`(${plain.join("|")})`, "iu"));
}
