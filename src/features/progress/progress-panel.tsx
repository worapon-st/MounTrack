import { useQuery } from "@tanstack/react-query";
import { PanelRight } from "lucide-react";
import { useMemo, useState } from "react";
import type { Project } from "@/api";
import { IconButton } from "@/components/ui/icon-button";
import { progressQuery } from "@/features/data/queries";
import type { Scope } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { formatDue } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import { Breakdown } from "./breakdown";
import { Chart } from "./chart";
import { at, daysOf, progressNow, untilToday, type Progress } from "./progress";

const numbers = [
  { key: "scope", label: "Scope", colour: "bg-muted-foreground" },
  { key: "started", label: "Started", colour: "bg-progress" },
  { key: "completed", label: "Completed", colour: "bg-done" },
] as const;

/** How far a project is, how it got there, and where its due dates lead. */
export function ProgressPanel({ scope, project }: { scope: Scope; project: Project }) {
  const { workspace, changeSettings } = useShell();
  const today = useToday();
  const { data: history, error } = useQuery(progressQuery(scope));
  const now = useMemo(() => progressNow(workspace, scope, today), [workspace, scope, today]);
  const [pointed, setPointed] = useState<string | null>(null);

  const { from, to } = daysOf(history ?? [], now.forecast, project.startDate, project.dueDate, today);
  const past = untilToday(history ?? [], now, from, today);
  const shown = pointed && pointed >= from && pointed <= to ? pointed : today;
  const then = at(past, shown);
  const says =
    shown > today
      ? `${formatDue(shown, today)}: ${at(now.forecast, shown)?.value ?? now.completed} of ${now.scope} completed, if all goes to plan.`
      : `${formatDue(shown, today)}: ${then?.scope ?? 0} in scope, ${then?.started ?? 0} started, ${then?.completed ?? 0} completed.`;

  return (
    <section aria-label="Progress" className="rounded-lg border p-4">
      <header className="flex items-center justify-between pb-3">
        <h3 className="font-semibold">Progress</h3>
        <IconButton icon={PanelRight} size="sm" label="Hide progress" onClick={() => changeSettings({ progressHidden: true })} />
      </header>
      {now.scope === 0 && !history?.length ? (
        <p className="text-muted-foreground">Add tasks, and this shows how far they are.</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 pb-4">
            {numbers.map(({ key, label, colour }) => (
              <div key={key}>
                <dt className="flex items-center gap-1.5 text-meta text-muted-foreground">
                  <span aria-hidden className={cn("size-2.25 rounded-xs", colour)} />
                  {label}
                </dt>
                <dd className="text-page tabular-nums">{now[key]}</dd>
              </div>
            ))}
          </dl>
          {error ? (
            <p role="alert" className="pb-4 text-muted-foreground">
              {error.message}
            </p>
          ) : history ? (
            <Chart past={past} forecast={now.forecast} from={from} to={to} today={today} shown={shown} says={says} onShow={setPointed} />
          ) : (
            <div aria-busy className="h-48.5" />
          )}
          <p className="min-h-15 pt-3 pb-3.5">
            {says} {outlook(now, today)}
          </p>
          {now.scope > 0 && <Breakdown scope={scope} tasks={now.tasks} />}
        </>
      )}
    </section>
  );
}

/** What the dotted line says, in words. */
function outlook({ scope, completed, ends, undated }: Progress, today: string): string {
  if (scope === 0) return "";
  if (completed === scope) return "Everything is done.";
  if (ends === null) return "Give tasks a due date to see where this leads.";
  const without = undated > 0 ? `, without the ${undated} that ${undated === 1 ? "has" : "have"} none` : "";
  if (ends < today) return `Every due date has passed${without}.`;
  const day = formatDue(ends, today);
  return `The dotted line follows the due dates and ends ${day === "Today" || day === "Tomorrow" ? day.toLowerCase() : `on ${day}`}${without}.`;
}
