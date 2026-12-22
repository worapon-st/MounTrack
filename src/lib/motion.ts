import { useReducedMotion, type Transition } from "motion/react";

/** DESIGN.md section 8. */
const timings = {
  highlight: { type: "spring", stiffness: 350, damping: 35 },
  check: { duration: 0.2, ease: "easeOut" },
  sidebar: { duration: 0.4, ease: [0.75, 0, 0.25, 1] },
} satisfies Record<string, Transition>;

/** With reduced motion on, everything goes straight to its end state. */
export function useTiming(name: keyof typeof timings): Transition {
  return useReducedMotion() ? { duration: 0 } : timings[name];
}
