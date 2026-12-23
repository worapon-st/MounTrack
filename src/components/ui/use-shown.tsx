import { useState, type ReactNode } from "react";
import { Button } from "./button";

/** Shows a long list in steps. `more` is a button while some are left out. */
export function useShown(total: number, step: number): { limit: number; more: ReactNode } {
  const [limit, setLimit] = useState(step);
  const left = total - limit;
  return {
    limit,
    more: left > 0 && (
      <Button variant="ghost" onClick={() => setLimit(limit + step)}>
        Show {Math.min(step, left)} more of {left}
      </Button>
    ),
  };
}
