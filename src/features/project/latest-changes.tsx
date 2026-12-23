import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import type { ChangeLine } from "@/api";
import { changesQuery } from "@/features/data/queries";
import type { Scope } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";
import { CategoryMark } from "@/features/tasks/status-mark";
import { dayOf, formatDue } from "@/lib/calendar";
import { useToday } from "@/lib/use-today";

const icon = "size-4 shrink-0 stroke-[1.75] text-muted-foreground";

/** The last things that happened to the tasks of a project. */
export function LatestChanges({ scope }: { scope: Scope }) {
  const { workspace, open } = useShell();
  const today = useToday();
  const { data, error } = useQuery(changesQuery(scope));
  if (error) {
    return (
      <p role="alert" className="text-muted-foreground">
        {error.message}
      </p>
    );
  }
  if (!data) return null;
  if (data.length === 0) return <p className="text-muted-foreground">What you do to its tasks shows here.</p>;
  return (
    <ul className="-mx-2">
      {data.map((line) => {
        const { mark, before, after } = sentence(line);
        const here = workspace.task.has(line.taskId);
        return (
          <li key={line.id} className="flex min-h-9 items-center gap-3 px-2">
            {mark}
            <p className="min-w-0 flex-1 truncate" title={line.title}>
              {line.byAi ? "The agent" : "You"} {before}{" "}
              {here ? (
                <button
                  type="button"
                  className="rounded-sm underline-offset-3 hover:underline"
                  onClick={() => open({ kind: "task", id: line.taskId })}
                >
                  {line.title}
                </button>
              ) : (
                line.title
              )}
              {after && ` ${after}`}
            </p>
            <span className="shrink-0 text-meta text-muted-foreground">{formatDue(dayOf(line.at), today)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function sentence({ action, status }: ChangeLine): { mark: ReactNode; before: string; after?: string } {
  if (status && action === "update") {
    const mark = <CategoryMark category={status.category} className="size-4" />;
    if (status.category === "done") return { mark, before: "finished" };
    if (status.category === "cancelled") return { mark, before: "cancelled" };
    return { mark, before: "moved", after: `to ${status.name}` };
  }
  switch (action) {
    case "create":
      return { mark: <Plus aria-hidden className={icon} />, before: "added" };
    case "delete":
      return { mark: <Trash2 aria-hidden className={icon} />, before: "deleted" };
    case "restore":
      return { mark: <RotateCcw aria-hidden className={icon} />, before: "restored" };
    default:
      return { mark: <Pencil aria-hidden className={icon} />, before: "changed" };
  }
}
