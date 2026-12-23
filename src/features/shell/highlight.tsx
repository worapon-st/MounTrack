import { motion } from "motion/react";
import { useTiming } from "@/lib/motion";

/** The box behind the active item. It slides when another becomes active. */
export function Highlight({ group }: { group: string }) {
  return (
    <motion.span
      layoutId={group}
      // It moves by being drawn in another place. Without this, motion measures the page on every render.
      layoutDependency={group}
      transition={useTiming("highlight")}
      className="absolute inset-0 rounded-md border bg-background"
    />
  );
}
