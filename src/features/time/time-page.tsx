import { ChevronLeft, ChevronRight, Timer } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { EmptyState, ErrorState, Loading } from "@/components/ui/state";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { Page } from "@/features/shell/page";
import { addDays, formatRange, weekdayOf } from "@/lib/calendar";
import { useToday } from "@/lib/use-today";
import { DayBars } from "./day-bars";
import { WeekTable } from "./week-table";
import { formatSpent, sumBy, total } from "./totals";
import { useDays } from "./use-days";

const mondayOf = (day: string) => addDays(day, -weekdayOf(day));

/** What a week went to: each day, each task, and how that compares with the estimates. */
export function TimePage() {
  const today = useToday();
  const [chosen, setChosen] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const thisWeek = mondayOf(today);
  const monday = chosen ?? thisWeek;
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(monday, index)), [monday]);
  const { all, error, retry } = useDays(monday, addDays(monday, 6));
  const go = (by: number) => {
    const next = addDays(monday, by * 7);
    if (next <= thisWeek) setChosen(next === thisWeek ? null : next);
  };
  useViewKeys({ side: go });

  return (
    <Page
      title="Time"
      actions={
        <>
          {monday !== thisWeek && <Button onClick={() => setChosen(null)}>This week</Button>}
          <div className="flex items-center gap-0.5">
            <IconButton icon={ChevronLeft} label="Week before" keys={["←"]} onClick={() => go(-1)} />
            <span aria-live="polite" className="min-w-36 text-center tabular-nums">
              {formatRange(monday, addDays(monday, 6), today)}
            </span>
            <IconButton icon={ChevronRight} label="Week after" keys={["→"]} disabled={monday === thisWeek} onClick={() => go(1)} />
          </div>
        </>
      }
    >
      {error && <ErrorState title="The time could not be read" message={error.message} onRetry={retry} />}
      {!all && !error && <Loading label="Adding up the week" />}
      {all?.length === 0 && (
        <EmptyState icon={Timer} title={monday === thisWeek ? "No time tracked this week" : "No time tracked in this week"}>
          Start the timer on a task, or add time by hand on its page. The week adds up here.
        </EmptyState>
      )}
      {all && all.length > 0 && (
        <div className="grid max-w-240 gap-8">
          <section aria-label="Days" className="grid max-w-140 gap-4">
            <p className="text-task tabular-nums">{formatSpent(total(all))}</p>
            <DayBars
              days={days}
              spent={sumBy(all, ({ day }) => day)}
              today={today}
              shown={pointed ?? (monday === thisWeek ? today : "")}
              onShow={setPointed}
            />
          </section>
          <WeekTable all={all} days={days} today={today} />
        </div>
      )}
    </Page>
  );
}
