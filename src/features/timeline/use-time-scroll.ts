import { useReducedMotion } from "motion/react";
import { useLayoutEffect, useState, type RefObject } from "react";
import { dayNumber } from "@/lib/calendar";
import { dayWidth, daysIn, type Stretch, type Zoom } from "./days";
import type { Timeline } from "./use-timeline";

/** Today, or the day to keep in place, is this far into the timeline. */
const AHEAD = 0.38;

/** A place on a pixel can be a hair before its day. */
const floor = (left: number | null) => left && Math.floor(left + 0.01);

type TimeScrollOptions = {
  scroller: RefObject<HTMLElement | null>;
  timeline: Timeline;
  /** The day the page starts with, as a number. */
  first: number;
  /** How wide the part with the days is. */
  track: number;
  today: string;
};

/** Which days are in sight, and the ways to others. It stays on the same day when the page changes around it. */
export function useTimeScroll({ scroller, timeline, first, track, today }: TimeScrollOptions) {
  const still = useReducedMotion();
  const day = dayWidth[timeline.zoom];
  const start = dayNumber(today) - Math.round((track * AHEAD) / day);
  /** The whole day at the left edge, so scrolling within a day draws nothing again. */
  const [edge, setEdge] = useState(() => floor(timeline.place().left));
  const seen = { from: (edge ?? start) - first, to: (edge ?? start) - first + Math.floor(Math.max(0, track - 1) / day) };

  useLayoutEffect(() => {
    if (track > 0) scroller.current?.scrollTo({ left: ((timeline.place().left ?? start) - first) * day, behavior: "instant" });
    // Scrolling itself must not come back here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first, day, track]);

  const goTo = (left: number) => scroller.current?.scrollTo({ left: Math.round(left / day) * day, behavior: still ? "auto" : "smooth" });
  const left = () => scroller.current?.scrollLeft ?? 0;
  return {
    seen,
    onScroll: () => {
      if (track <= 0) return;
      const next = first + left() / day;
      timeline.keep(next);
      setEdge(floor(next));
    },
    page: (by: number) => goTo(left() + by * track * 0.8),
    now: () => goTo((start - first) * day),
    /** Brings a bar in sight, if it is not. */
    reveal: (at: Stretch) => {
      const from = (dayNumber(at.from) - first) * day;
      const width = daysIn(at) * day;
      const least = Math.min(width, 40);
      if (from + width < left() + least || from > left() + track - least) goTo(from - track * AHEAD);
    },
    setZoom: (zoom: Zoom) => {
      const middle = first + (left() + track * AHEAD) / day;
      const next = middle - (track * AHEAD) / dayWidth[zoom];
      timeline.keep(next);
      setEdge(floor(next));
      timeline.setZoom(zoom);
    },
  };
}
