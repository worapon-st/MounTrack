import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Segmented } from "@/components/ui/segmented";
import { formatRange } from "@/lib/calendar";
import type { Stretch, Zoom } from "./days";

const zooms = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] as const;

type TimelineBarProps = {
  days: Stretch;
  today: string;
  zoom: Zoom;
  onZoom: (zoom: Zoom) => void;
  onPage: (by: 1 | -1) => void;
  onToday: () => void;
  /** What to do when there is nothing to see yet. */
  hint: string | null;
};

/** Which days show, and the ways to others. */
export function TimelineBar({ days, today, zoom, onZoom, onPage, onToday, hint }: TimelineBarProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-6 pb-3">
      <h2 className="min-w-38 text-section tabular-nums">{formatRange(days.from, days.to, today)}</h2>
      <div className="flex items-center gap-0.5">
        <IconButton icon={ChevronLeft} size="sm" label="Earlier" keys={["PgUp"]} onClick={() => onPage(-1)} />
        <IconButton icon={ChevronRight} size="sm" label="Later" keys={["PgDn"]} onClick={() => onPage(1)} />
      </div>
      <Button size="sm" onClick={onToday}>
        Today
      </Button>
      {hint && <p className="min-w-0 truncate text-muted-foreground">{hint}</p>}
      <Segmented className="ml-auto" label="Zoom" value={zoom} onValueChange={onZoom} options={zooms} />
    </div>
  );
}
