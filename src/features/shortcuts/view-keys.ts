import { useEffect } from "react";
import type { ProjectView } from "@/features/project/views";

/** What the view in front lets the keys and the palette do. A part it leaves out does nothing. */
export interface ViewKeys {
  /** The list a new task goes to. */
  newTaskList?: () => string | null;
  /** The selected tasks, or else the one in focus. */
  targets?: () => string[];
  /** Only the selected tasks. */
  selected?: () => string[];
  /** To the next or the previous task. Extending adds it to the selection. */
  step?: (by: 1 | -1, extend: boolean) => void;
  /** To the column on the side. */
  side?: (by: 1 | -1) => void;
  /** To what is earlier or later than on screen. */
  page?: (by: 1 | -1) => void;
  /** Back to today. */
  now?: () => void;
  /** Moves the task itself. */
  move?: (to: "up" | "down" | "left" | "right") => void;
  /** Makes the task end a day later or earlier. */
  stretch?: (by: 1 | -1) => void;
  /** Opens the task beside the view, or in its own tab. */
  open?: (inTab: boolean) => void;
  /** Changes the title in place, where the view can. */
  rename?: () => void;
  /** To the field for a comment on the task. */
  comment?: () => void;
  toggle?: () => void;
  selectAll?: () => void;
  /** Escape: closes the panel, or empties the selection. */
  clear?: () => void;
  filter?: () => void;
  show?: (view: ProjectView) => void;
}

let mounted: ViewKeys[] = [];

/** Everything on screen that listens to keys, the newest on top. */
export function viewKeys(): ViewKeys {
  return Object.assign({}, ...mounted) as ViewKeys;
}

export function useViewKeys(keys: ViewKeys) {
  // After every render, so the keys always see what is on screen now.
  useEffect(() => {
    mounted = [...mounted, keys];
    return () => {
      mounted = mounted.filter((other) => other !== keys);
    };
  });
}
