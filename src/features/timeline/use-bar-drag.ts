import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { Grip } from "./days";

/** What is under the pointer now. */
export type Drag = { id: string } & (
  | { kind: "bar"; grip: Grip; ids: string[]; days: number }
  /** New days for a task without any, counted from the first day there is. */
  | { kind: "draw"; from: number; to: number }
  /** A line to the task that has to wait. The point is in the page of the timeline. */
  | { kind: "link"; x: number; y: number; over: string | null }
);

export type Start = { id: string } & ({ kind: "bar"; grip: Grip; ids: string[] } | { kind: "draw" } | { kind: "link" });

type BarDragOptions = {
  scroller: RefObject<HTMLElement | null>;
  /** The width of a day, and of the titles on the left. */
  day: number;
  side: number;
  onDrop: (drag: Drag) => void;
};

/** This close to the edge the timeline scrolls along. */
const EDGE = 48;
const FAR = 4;

/** Drags bars by whole days, and lines from one to another. Escape puts everything back. */
export function useBarDrag({ scroller, day, side, onDrop }: BarDragOptions) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  // The timeline can be drawn again during a drag, so the end asks for the newest.
  const drop = useRef(onDrop);
  useEffect(() => void (drop.current = onDrop));

  function begin(event: ReactPointerEvent, start: Start) {
    const page = scroller.current;
    // With a key held a click selects.
    if (!page || event.button !== 0 || event.ctrlKey || event.shiftKey || event.metaKey) return;
    event.stopPropagation();
    stop.current?.();
    const first = { x: event.clientX, y: event.clientY };
    const at = { ...first };
    const scrolled = page.scrollLeft;
    const edge = page.getBoundingClientRect();
    const inPage = (x: number, left: number) => x - edge.left - side + left;
    let now: Drag | null = null;
    let frame = 0;

    const look = (): Drag => {
      if (start.kind === "bar") return { ...start, days: Math.round((at.x - first.x + page.scrollLeft - scrolled) / day) };
      if (start.kind === "draw") {
        const days = [inPage(first.x, scrolled), inPage(at.x, page.scrollLeft)].map((x) => Math.floor(x / day));
        return { ...start, from: Math.min(...days), to: Math.max(...days) };
      }
      const over = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>("[data-task]")?.dataset["task"] ?? null;
      return { ...start, x: inPage(at.x, page.scrollLeft), y: at.y - edge.top + page.scrollTop, over: over === start.id ? null : over };
    };
    const show = () => {
      const next = look();
      if (JSON.stringify(next) === JSON.stringify(now)) return;
      now = next;
      setDrag(next);
    };
    const along = () => {
      const by = (point: number, low: number, high: number) =>
        point > high - EDGE ? point - high + EDGE : point < low + EDGE ? point - low - EDGE : 0;
      const [x, y] = [by(at.x, edge.left + side, edge.right), start.kind === "link" ? by(at.y, edge.top + EDGE, edge.bottom) : 0];
      if (x || y) {
        page.scrollBy(Math.max(-24, Math.min(24, x / 3)), Math.max(-24, Math.min(24, y / 3)));
        show();
      }
      frame = requestAnimationFrame(along);
    };
    const move = (moved: PointerEvent) => {
      [at.x, at.y] = [moved.clientX, moved.clientY];
      if (now === null) {
        if (Math.hypot(at.x - first.x, at.y - first.y) < FAR) return;
        frame = requestAnimationFrame(along);
      }
      show();
    };
    const end = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", key, true);
      stop.current = null;
      setDrag(null);
    };
    const up = () => {
      // A click on an empty day is a day too.
      const last = now ?? (start.kind === "draw" ? look() : null);
      end();
      if (!last) return;
      // The click that follows is not meant for the task.
      const quiet = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", quiet, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", quiet, true));
      drop.current(last);
    };
    const key = (pressed: KeyboardEvent) => {
      if (pressed.key === "Escape") end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", key, true);
    stop.current = end;
  }

  return { drag, begin };
}
