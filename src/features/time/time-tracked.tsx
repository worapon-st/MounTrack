import { useMemo, useState } from "react";
import { Keys } from "@/components/ui/keys";
import { useShell } from "@/features/shell/shell-context";
import { addDays, weekdayOf } from "@/lib/calendar";
import { shortDays } from "@/lib/recurrence";
import { DayBars } from "./day-bars";
import { formatSpent, sumBy, total } from "./totals";
import { useDays } from "./use-days";

/** The last seven days on Today, and what most of a day went to. */
export function TimeTracked({ today }: { today: string }) {
  const { workspace, open } = useShell();
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(today, index - 6)), [today]);
  const { all, error } = useDays(addDays(today, -6), today);
  const [pointed, setPointed] = useState<string | null>(null);
  const shown = pointed ?? today;
  if (error) {
    return (
      <section aria-label="Time tracked">
        <h2 className="pb-2 text-section">Time tracked</h2>
        <p role="alert" className="text-muted-foreground">
          {error.message}
        </p>
      </section>
    );
  }
  if (!all) return null;

  const [most] = [
    ...sumBy(
      all.filter(({ day }) => day === shown),
      ({ taskId }) => taskId,
    ),
  ].sort((a, b) => b[1] - a[1]);
  const spent = sumBy(all, ({ day }) => day);
  const name = shortDays[weekdayOf(shown)];
  return (
    <section aria-label="Time tracked">
      <div className="flex items-baseline justify-between gap-3 pb-3">
        <h2 className="text-section">Time tracked</h2>
        {all.length > 0 && (
          <button
            type="button"
            onClick={() => open({ kind: "time" })}
            className="rounded-sm text-muted-foreground tabular-nums underline-offset-4 hover:text-foreground hover:underline"
          >
            {formatSpent(total(all))} in 7 days
          </button>
        )}
      </div>
      {all.length === 0 ? (
        <p className="text-muted-foreground">
          Nothing yet. Choose a task and press <Keys keys={["W"]} /> to start its timer.
        </p>
      ) : (
        <>
          <DayBars days={days} spent={spent} today={today} shown={shown} onShow={setPointed} onOpen={() => open({ kind: "time" })} />
          <p className="truncate pt-3">
            {most
              ? `${name}, ${formatSpent(spent.get(shown) ?? 0)}, mostly ${workspace.task.get(most[0])?.title ?? ""}`
              : `${name}, no time tracked`}
          </p>
        </>
      )}
    </section>
  );
}
