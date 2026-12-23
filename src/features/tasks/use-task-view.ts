import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { useShell } from "@/features/shell/shell-context";
import { rememberOrder } from "./order";

interface State {
  /** The task the keys act on, and where it was, in case it goes away. */
  current: string | null;
  at: number;
  selected: ReadonlySet<string>;
  /** Where a Shift selection started. */
  anchor: string | null;
  panel: string | null;
}
const nothing: State = { current: null, at: 0, selected: new Set(), anchor: null, panel: null };

/** Coming back to a tab finds it as I left it, until the app closes. */
const remembered = new Map<string, State>();

export interface TaskView {
  /** The task the keys act on. */
  current: string | null;
  selected: ReadonlySet<string>;
  /** The task open beside the view. */
  panel: string | null;
  /** A plain click opens the task. With Ctrl or Shift it is selected instead. */
  click: (id: string, event: MouseEvent) => void;
  /** A task got the focus. */
  focus: (id: string) => void;
  toggle: (id: string) => void;
  openPanel: (id: string) => void;
  openTab: (id: string) => void;
  closePanel: () => void;
  clear: () => void;
  /** The selection when this task is part of it, or else only this task. */
  together: (id: string) => string[];
  /** Goes to a task and gives it the focus. */
  goTo: (id: string) => void;
  /** Gives the focus to the current task after the next change on screen. */
  askFocus: () => void;
  /** True once after that was asked for this task. The task that takes the focus calls it. */
  takeFocus: (id: string) => boolean;
}

/**
 * The current task, the selection and the panel of one view, and the keys that
 * work on them. `columns` holds the ids on screen, top to bottom, one array for
 * each column. A list has one.
 */
export function useTaskView(key: string, columns: string[][]): TaskView {
  const shell = useShell();
  const [saved, setState] = useState<State>(() => remembered.get(key) ?? nothing);
  // Which task is to get the focus, or true for the current one. The task that was current before
  // can still have an effect to run, and must not take what is meant for the next one.
  const wantsFocus = useRef<string | boolean>(false);
  const ids = columns.flat();
  const here = present(saved, ids);
  // The task beside the view can be out of its filter, but not deleted.
  const state = here.panel && !shell.workspace.task.has(here.panel) ? { ...here, panel: null } : here;
  useEffect(() => void remembered.set(key, state));

  const change = (patch: Partial<State>) => setState({ ...state, ...patch });
  const goTo = (id: string, extra: Partial<State> = {}) => {
    wantsFocus.current = id;
    change({
      current: id,
      at: ids.indexOf(id),
      anchor: id,
      ...(state.panel && { panel: id }),
      ...extra,
    });
  };
  /** Everything between where Shift was first held and here. */
  const upTo = (id: string) => {
    const from = ids.indexOf(state.anchor ?? state.current ?? id);
    const to = ids.indexOf(id);
    return { selected: new Set(ids.slice(Math.min(from, to), Math.max(from, to) + 1)), anchor: ids[from] ?? id };
  };
  const toggle = (id: string) => {
    const selected = new Set(state.selected);
    if (!selected.delete(id)) selected.add(id);
    change({ selected, current: id, at: ids.indexOf(id), anchor: id });
  };
  const openTab = (id: string) => {
    rememberOrder(ids);
    shell.open({ kind: "task", id });
  };
  const openPanel = (id: string) => {
    rememberOrder(ids);
    change({ panel: id, current: id, at: ids.indexOf(id), anchor: id });
  };
  const closePanel = () => {
    wantsFocus.current = true;
    change({ panel: null });
  };
  const clear = () => change({ selected: new Set() });

  useViewKeys({
    targets: () => (state.selected.size > 0 ? [...state.selected] : state.current ? [state.current] : []),
    selected: () => [...state.selected],
    step: (by, extend) => {
      const column = columns.find((column) => state.current !== null && column.includes(state.current));
      const next = column ? column[column.indexOf(state.current ?? "") + by] : by > 0 ? ids[0] : ids.at(-1);
      if (next) goTo(next, extend ? upTo(next) : {});
      // The first or the last one. It may not have the focus yet, after a change of view.
      else if (state.current) goTo(state.current, { anchor: state.anchor });
    },
    side: (by) => {
      const from = columns.findIndex((column) => state.current !== null && column.includes(state.current));
      if (from < 0) return;
      const row = columns[from]?.indexOf(state.current ?? "") ?? 0;
      for (let index = from + by; index >= 0 && index < columns.length; index += by) {
        const next = columns[index]?.[Math.min(row, (columns[index]?.length ?? 0) - 1)];
        if (next) return goTo(next);
      }
    },
    open: (inTab) => {
      if (state.current) (inTab ? openTab : openPanel)(state.current);
    },
    toggle: () => state.current && toggle(state.current),
    selectAll: () => change({ selected: new Set(ids) }),
    clear: () => (state.panel ? closePanel() : clear()),
  });

  return {
    current: state.current,
    selected: state.selected,
    panel: state.panel,
    click: (id, event) => {
      if (event.shiftKey) change({ ...upTo(id), current: id, at: ids.indexOf(id) });
      else if (event.ctrlKey || event.metaKey) toggle(id);
      else openPanel(id);
    },
    focus: (id) => {
      if (id !== state.current) change({ current: id, at: ids.indexOf(id), anchor: id });
    },
    toggle,
    openPanel,
    openTab,
    closePanel,
    clear,
    together: (id) => (state.selected.has(id) ? ids.filter((other) => state.selected.has(other)) : [id]),
    goTo,
    askFocus: () => {
      wantsFocus.current = true;
    },
    takeFocus: (id) => {
      if (wantsFocus.current !== true && wantsFocus.current !== id) return false;
      wantsFocus.current = false;
      return true;
    },
  };
}

/** Drops what is no longer on screen. When the current task goes, the one that took its place is next. */
function present(state: State, ids: string[]): State {
  const here = new Set(ids);
  const lost = state.current !== null && !here.has(state.current);
  const selectedHere = [...state.selected].every((id) => here.has(id));
  if (!lost && selectedHere) return state;
  return {
    ...state,
    current: lost ? (ids[Math.min(state.at, ids.length - 1)] ?? null) : state.current,
    selected: selectedHere ? state.selected : new Set([...state.selected].filter((id) => here.has(id))),
  };
}

/** Props that make an element stand for a task: it can be focused, clicked and reached with the keys. */
export function useTaskElement<T extends HTMLElement>(view: TaskView, id: string) {
  const ref = useRef<T>(null);
  const current = view.current === id;
  useEffect(() => {
    if (current && view.takeFocus(id)) ref.current?.focus({ preventScroll: true });
  });
  return {
    ref,
    "data-task": id,
    "data-current": current || undefined,
    "data-selected": view.selected.has(id) || undefined,
    // One stop for Tab in the whole view. The arrow keys do the rest.
    tabIndex: current || view.current === null ? 0 : -1,
    onFocus: () => view.focus(id),
    onClick: (event: MouseEvent) => {
      if (isOnTask(event)) view.click(id, event);
    },
    onDoubleClick: (event: MouseEvent) => {
      if (isOnTask(event)) view.openTab(id);
    },
  };
}

/** Not on a button inside it, and not in a menu that belongs to it but floats elsewhere. */
function isOnTask({ target, currentTarget, defaultPrevented }: MouseEvent): boolean {
  if (defaultPrevented || !(target instanceof Element) || !currentTarget.contains(target)) return false;
  return target.closest("button, a, input, textarea") === null;
}
