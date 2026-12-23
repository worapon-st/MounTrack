import { useEffect } from "react";

/** A key such as Escape or Delete must not reach the view while something is dragged. */
export function useNoKeys(dragging: boolean) {
  useEffect(() => {
    if (!dragging) return;
    const key = (event: KeyboardEvent) => event.preventDefault();
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [dragging]);
}
