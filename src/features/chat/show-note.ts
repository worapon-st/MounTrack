import { useSyncExternalStore } from "react";
import type { Shell } from "@/features/shell/shell-context";

/** The note that Chat has to bring into view. It is remembered, so it stays loaded. */
type Wanted = { id: string };

let wanted: Wanted | null = null;
let shown: Wanted | null = null;
const listeners = new Set<() => void>();

function want(next: Wanted | null) {
  wanted = next;
  listeners.forEach((notify) => notify());
}

/** Opens Chat at one note, from Find, a tag or what the note became. */
export function showNote({ open }: Pick<Shell, "open">, id: string) {
  want({ id });
  open({ kind: "chat" });
}

export const useWantedNote = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => void listeners.delete(notify);
    },
    () => wanted,
  );

/** Whether this is the first time it is on screen. Asking twice brings it into view twice. */
export function firstShown(note: Wanted): boolean {
  if (shown === note) return false;
  shown = note;
  return true;
}

export const forgetWanted = () => want(null);
