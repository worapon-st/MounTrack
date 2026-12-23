import type { Status, StatusCategory } from "@/api";
import { StatusIcon } from "@/components/ui/status-icon";
import { categoryNames, categoryShapes } from "./names";

/** How far each active status is along the way, by id: a half, then up to nearly full. */
export function activeSteps(statuses: Status[]): Map<string, number> {
  const steps = new Map<string, number>();
  const sets = Map.groupBy(
    statuses.filter((status) => status.category === "active"),
    (status) => status.listId ?? status.spaceId,
  );
  for (const set of sets.values()) {
    set.forEach((status, index) => steps.set(status.id, set.length <= 2 ? (index + 2) / 4 : (index + 1) / (set.length + 1)));
  }
  return steps;
}

type StatusMarkProps = { status: Status; step: number | undefined; className?: string };

/** The ring of one of my own statuses. The last of several active ones has the review colour. */
export function StatusMark({ status, step = 0.5, className = "" }: StatusMarkProps) {
  if (status.category !== "active") return <CategoryMark category={status.category} label={status.name} className={className} />;
  return <StatusIcon label={status.name} filled={step} tone={step >= 0.75 ? "review" : "progress"} className={className} />;
}

type CategoryMarkProps = { category: StatusCategory; label?: string; className?: string };

export function CategoryMark({ category, label = categoryNames[category], className = "" }: CategoryMarkProps) {
  return <StatusIcon status={categoryShapes[category]} label={label} className={className} />;
}
