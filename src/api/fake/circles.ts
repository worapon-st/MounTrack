import type { Task, TaskEdit } from "../types.gen";

/** Refuses a task that would wait for itself, through others or not, with the words of the service. */
export function refuseCircles(tasks: Task[], ids: string[], edits: TaskEdit[], refuse: (message: string) => never) {
  const known = new Map(tasks.map((task) => [task.id, task]));
  for (const edit of edits) {
    if (edit.set !== "addBlocker") continue;
    for (const id of ids) {
      if (id === edit.to) refuse("A task cannot wait for itself.");
      const chain = chainOf(known, edit.to, id);
      if (!chain) continue;
      const [first, ...rest] = chain.map((one) => `“${known.get(one)?.title ?? ""}”`);
      const last = rest.pop();
      const more = rest.length > 1 ? ` and ${rest.length - 1} more` : "";
      const through = rest.length > 0 ? ` through ${rest[0]}${more}` : "";
      refuse(`${first} already waits for ${last}${through}. The other way around too would go in a circle.`);
    }
  }
}

/** The shortest row of tasks from one to another, each waiting for the next. */
function chainOf(known: ReadonlyMap<string, Task>, from: string, to: string): string[] | null {
  const chains = [[from]];
  const seen = new Set([from]);
  for (const chain of chains) {
    const last = chain.at(-1) ?? "";
    if (last === to) return chain;
    for (const next of known.get(last)?.blockedBy ?? []) {
      if (!seen.has(next)) chains.push([...chain, next]);
      seen.add(next);
    }
  }
  return null;
}
