import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useShell } from "@/features/shell/shell-context";
import { useToday } from "@/lib/use-today";
import { useAgent } from "./agent-context";
import { groupSuggestions } from "./describe";
import { SuggestionGroups } from "./suggestion-group";

/** So that what I do today stays in sight. */
const FIRST = 3;

/** Everything that waits for me, on Today. */
export function WaitingList() {
  const { workspace } = useShell();
  const { waiting, approve } = useAgent();
  const today = useToday();
  const [all, setAll] = useState(false);
  const groups = groupSuggestions(waiting.all, workspace, today);
  if (groups.length === 0) return null;
  const shown = all ? groups : groups.slice(0, FIRST);
  const fits = waiting.all.filter(({ outOfDate }) => outOfDate === null);
  return (
    <section aria-label="Suggestions" className="pb-10">
      <div className="flex min-h-7 items-center justify-between gap-3 pb-2">
        <h2 className="text-section">{groups.length === 1 ? "1 change waits for you" : `${groups.length} changes wait for you`}</h2>
        {groups.length > 1 && shown.length === groups.length && fits.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => approve(fits)}>
            Approve everything
          </Button>
        )}
      </div>
      <SuggestionGroups suggestions={shown.flatMap(({ suggestions }) => suggestions)} />
      {groups.length > FIRST && (
        <Button size="sm" variant="ghost" className="mt-2 -ml-2.5" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show ${groups.length - FIRST} more`}
        </Button>
      )}
    </section>
  );
}
