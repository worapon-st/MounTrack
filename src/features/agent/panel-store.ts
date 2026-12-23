import { useSyncExternalStore } from "react";
import type { AiScope } from "@/api";

interface Panel {
  open: boolean;
  large: boolean;
  /** The conversation in it. None starts a new one. */
  conversation: string | null;
  /** What I chose that it can see. None follows what is on screen. */
  scope: AiScope | null;
  /** Talk without tools, for a model that has none. */
  plain: boolean;
  /** What is typed and not sent. The bar and the panel are the same field. */
  draft: string;
  /** The task open beside a view. */
  beside: string | null;
}

const fresh = { conversation: null, scope: null, plain: false };
let panel: Panel = { open: false, large: false, draft: "", beside: null, ...fresh };
const listeners = new Set<() => void>();

export function setPanel(patch: Partial<Panel>) {
  panel = { ...panel, ...patch };
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export const getPanel = (): Panel => panel;
export const usePanel = (): Panel => useSyncExternalStore(subscribe, () => panel);

/** The panel goes away and the next request starts a new conversation. */
export const closePanel = () => setPanel({ open: false, ...fresh });
export const newConversation = () => setPanel(fresh);

let wantsFocus = false;

/** Opens the panel with the cursor in its field, from anywhere in the app. */
export function openAgent(patch: Partial<Panel> = {}) {
  wantsFocus = true;
  setPanel({ open: true, ...patch });
  // Find gives the focus back to where it was as it closes, so this comes after.
  setTimeout(() => {
    if (!wantsFocus) return;
    wantsFocus = false;
    document.querySelector<HTMLTextAreaElement>("[data-agent-panel] textarea")?.focus();
  }, 30);
}
