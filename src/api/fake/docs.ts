import { cutLinks } from "@/lib/links";
import { predict } from "../predict";
import type { Action, Backlink, DocVersion, ItemRef, Link, SearchHit } from "../types.gen";
import { nextId, nextKey, type World } from "./build";
import { notesOf } from "./messages";
import { withComments } from "./timeline";

type DocAction = Extract<Action, { kind: "createDoc" | "editDoc" | "appendToDoc" }>;

const now = () => new Date().toISOString();

export function actOnDoc(world: World, action: DocAction, refuse: (message: string) => never): { world: World; id: string | null; title: string } {
  if (action.kind === "createDoc") {
    const title = action.title.trim() || refuse("Give the doc a title.");
    const doc = { id: nextId("doc"), parentId: action.parentId, title, sortKey: nextKey(), tags: [] };
    const structure = { ...world.structure, docs: [...world.structure.docs, doc] };
    return { id: doc.id, title, world: { ...world, structure, texts: { ...world.texts, [doc.id]: { body: action.body, updatedAt: now(), versions: [] } } } };
  }
  const { id } = action;
  const before = world.structure.docs.find((doc) => doc.id === id) ?? refuse("That doc is no longer here.");
  if (action.kind === "appendToDoc") {
    const body = world.texts[id]?.body ?? "";
    return { id: null, title: before.title, world: withBody(world, id, body ? `${body.trimEnd()}\n\n${action.text}` : action.text) };
  }
  let next: World = { ...world, ...predict(world, action) };
  for (const edit of action.edits) {
    if (edit.set === "title" && edit.to.trim() === "") refuse("Give the doc a title.");
    if (edit.set === "body") next = withBody(next, id, edit.to);
  }
  return { id: null, title: before.title, world: next };
}

function withBody(world: World, id: string, body: string): World {
  const text = world.texts[id] ?? { body: "", updatedAt: now(), versions: [] };
  const versions: DocVersion[] = text.body.trim() ? [{ id: nextId("version"), until: now(), body: text.body }, ...text.versions] : text.versions;
  return { ...world, texts: { ...world.texts, [id]: { body, updatedAt: now(), versions } } };
}

interface Source {
  item: ItemRef;
  title: string;
  text: string;
}

/** Everything that can hold links. */
const sources = ({ structure, tasks, details, texts }: World): Source[] => [
  ...tasks.map(({ id, title }) => ({ item: { kind: "task" as const, id }, title, text: details[id]?.description ?? "" })),
  ...structure.docs.map(({ id, title }) => ({ item: { kind: "doc" as const, id }, title, text: texts[id]?.body ?? "" })),
];

export function linksIn(world: World): Link[] {
  const all = sources(world);
  const shown = new Set(all.map(({ item }) => item.id));
  return all.flatMap(({ item, text }) => {
    const targets = cutLinks(text).flatMap((piece) => ("target" in piece && !piece.embed ? [piece.target] : []));
    const unique = new Map(targets.map((target) => [target.id, target]));
    return [...unique.values()]
      .filter(({ id }) => id !== item.id && shown.has(id))
      .map(({ kind, id }) => ({ from: item, to: { kind, id } }));
  });
}

export function backlinksTo(world: World, { id }: ItemRef): Backlink[] {
  const names = namesIn(world);
  const linked = sources(world)
    .filter(({ item, text }) => item.id !== id && text.includes(`:${id}|`))
    .map(({ item, title, text }): Backlink => {
      const line = text.split("\n").find((part) => part.includes(`:${id}|`)) ?? "";
      return { from: item, title, text: plain(readable(line, names)) };
    });
  return [...linked, ...notesOf(world, id)];
}

const namesIn = (world: World) => new Map(sources(world).map(({ item, title }) => [item.id, title]));

const readable = (text: string, names: Map<string, string>) =>
  cutLinks(text)
    .map((piece) => ("text" in piece ? piece.text : (names.get(piece.target.id) ?? piece.target.label)))
    .join("");

/** Without the signs that only say how a text looks. */
const plain = (text: string) =>
  text
    .split("\n")
    .filter((line) => !/^\s*```|^[|\-: ]*$/.test(line))
    .map((line) => line.replace(/^\s*((- |\* |\+ |> |\| |\[[ x]\] |#+ )\s*)+/, "").replace(/\*\*|[`|\\]/g, ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

const around = (text: string, at: number) =>
  `${at > 60 ? "…" : ""}${plain(text.slice(Math.max(0, at - 60), at + 120))}${at + 120 < text.length ? "…" : ""}`;

export function searchIn(world: World, query: string): SearchHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const names = namesIn(world);
  const notes = world.messages.toReversed().map(({ id, body }): Source => ({ item: { kind: "message", id }, title: "", text: body }));
  const inComment = (body: string) => {
    const at = body.toLowerCase().indexOf(words[0] ?? "");
    return words.every((word) => body.toLowerCase().includes(word)) ? around(body, at) : null;
  };
  const found = [...sources(world), ...notes]
    .flatMap(({ item, title, text }) => {
      const body = readable(text, names);
      const [name, lower] = [title.toLowerCase(), body.toLowerCase()];
      if (!words.every((word) => name.includes(word) || lower.includes(word))) return [];
      const at = words.map((word) => lower.indexOf(word)).find((place) => place >= 0);
      return [{ item, title, text: at === undefined ? "" : around(body, at) }];
    });
  return withComments(world, found, inComment).slice(0, 20);
}
