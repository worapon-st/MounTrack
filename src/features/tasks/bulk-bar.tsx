import { CalendarDays, CircleDot, FolderInput, Hash, SignalHigh, Trash2, X, type LucideIcon } from "lucide-react";
import { AgentMark } from "@/components/agent/agent-mark";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Popover } from "@/components/ui/popover";
import { openAgent } from "@/features/agent/panel-store";
import { deleteItems } from "@/features/places/delete-items";
import { useShell, type Property } from "@/features/shell/shell-context";
import { PropertyPicker } from "./property-picker";

const actions: { property: Property; label: string; icon: LucideIcon }[] = [
  { property: "status", label: "Status", icon: CircleDot },
  { property: "priority", label: "Priority", icon: SignalHigh },
  { property: "due", label: "Due date", icon: CalendarDays },
  { property: "tags", label: "Tags", icon: Hash },
  { property: "list", label: "Move", icon: FolderInput },
];

/** What can be done to all selected tasks at once. It floats over the view while something is selected. */
export function BulkBar({ ids, onClear }: { ids: string[]; onClear: () => void }) {
  const shell = useShell();
  return (
    <div
      role="toolbar"
      aria-label="Selected tasks"
      className="absolute bottom-6 left-1/2 z-20 flex max-w-[calc(100%-2rem)] -translate-x-1/2 animate-pop items-center gap-1.5 rounded-2xl border bg-popover p-2 pl-4 shadow-float"
    >
      <p role="status" className="mr-1.5 shrink-0 font-medium whitespace-nowrap tabular-nums">
        {ids.length} selected
      </p>
      {actions.map(({ property, label, icon: Icon }) => (
        <Popover
          key={property}
          label={label}
          trigger={
            <Button size="sm">
              <Icon /> <span className="hidden @3xl:inline">{label}</span>
              <span className="sr-only @3xl:hidden">{label}</span>
            </Button>
          }
        >
          {(close) => <PropertyPicker property={property} ids={ids} onDone={close} />}
        </Popover>
      ))}
      <Button
        size="sm"
        title="Ask the agent about these tasks"
        onClick={() => openAgent({ conversation: null, plain: false, scope: { items: ids.map((id) => ({ kind: "task", id })), projects: false, docs: true, notes: false } })}
      >
        <AgentMark /> <span className="hidden @3xl:inline">Ask</span>
        <span className="sr-only @3xl:hidden">Ask the agent</span>
      </Button>
      <Button size="sm" variant="destructive" onClick={() => deleteItems(shell, ids.map((id) => ({ kind: "task", id })))}>
        <Trash2 /> <span className="hidden @3xl:inline">Move to Trash</span>
        <span className="sr-only @3xl:hidden">Move to Trash</span>
      </Button>
      <IconButton icon={X} label="Clear the selection" keys={["Esc"]} size="sm" onClick={onClear} />
    </div>
  );
}
