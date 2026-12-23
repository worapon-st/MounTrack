import { hashtagsIn, renameHashtag } from "@/lib/hashtags";
import type { Action, Backlink, Message, MessageQuery, Messages } from "../types.gen";
import { nextId, type World } from "./build";

type MessageAction = Extract<Action, { kind: "createMessage" | "editMessage" }>;

export const firstLine = (body: string) => (body.split("\n")[0] ?? "").slice(0, 80);

export function actOnMessage(world: World, action: MessageAction, refuse: (message: string) => never): { world: World; id: string | null; body: string } {
  const body = action.body.trim() || refuse("Write something first.");
  if (body.length > 20_000) refuse("This is too long for a note. Make it a doc.");
  const { structure } = world;
  const known = [...structure.tags];
  const tags = [...new Set(hashtagsIn(body).map((name) => {
    const same = known.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
    if (same) return same.id;
    const tag = { id: nextId("tag"), name };
    known.push(tag);
    return tag.id;
  }))];
  const next = known.length > structure.tags.length ? { ...world, structure: { ...structure, tags: known } } : world;
  if (action.kind === "editMessage") {
    return { id: null, body, world: changed(next, action.id, { body, tags }) };
  }
  const message: Message = { id: nextId("message"), body, tags, taskId: null, docId: null, createdAt: new Date().toISOString() };
  return { id: message.id, body, world: { ...next, messages: [...world.messages, message] } };
}

export const changed = (world: World, id: string, patch: Partial<Message>): World => ({
  ...world,
  messages: world.messages.map((message) => (message.id === id ? { ...message, ...patch } : message)),
});

/** The notes that have a tag say its new name. */
export function withNewTagName(world: World, id: string, to: string): World {
  const from = world.structure.tags.find((tag) => tag.id === id)?.name ?? "";
  if (!world.messages.some((message) => message.tags.includes(id))) return world;
  return {
    ...world,
    messages: world.messages.map((message) => (message.tags.includes(id) ? { ...message, body: renameHashtag(message.body, from, to) } : message)),
  };
}

export function newest({ messages }: World, { limit, tag, including }: MessageQuery): Messages {
  const all = tag ? messages.filter((message) => message.tags.includes(tag)) : messages;
  const from = including ? all.findIndex((message) => message.id === including) : -1;
  const count = Math.max(limit, from < 0 ? 0 : all.length - from + 10);
  return { messages: all.slice(-count), earlier: all.length > count };
}

/** The notes that became an item. */
export const notesOf = ({ messages }: World, id: string): Backlink[] =>
  messages
    .filter((message) => message.taskId === id || message.docId === id)
    .map((message) => ({ from: { kind: "message", id: message.id }, title: "", text: message.body.replace(/\s+/g, " ") }));
