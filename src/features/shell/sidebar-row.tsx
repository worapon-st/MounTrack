import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { ContextMenu, type MenuItem } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { Highlight } from "./highlight";

type SidebarRowProps = {
  icon: ReactNode;
  label: string;
  /** A fuller name for screen readers when the label is one word. */
  description?: string;
  collapsed?: boolean;
  active?: boolean;
  /** An action, not a place. */
  strong?: boolean;
  expanded?: boolean;
  /** Shown on the right, such as the number of tasks for today. */
  count?: number;
  onClick: () => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  /** How deep it is in the tree of spaces. */
  depth?: number;
  /** The rows that share one highlight, which moves between them. */
  group?: string;
};

export function SidebarRow(props: SidebarRowProps) {
  const { icon, label, description, collapsed, active, strong, expanded, count = 0, onClick, onKeyDown, depth, group = "sidebar" } = props;
  const inTree = depth !== undefined;
  return (
    <button
      type="button"
      aria-label={description ?? (count > 0 ? `${label}, ${count}` : undefined)}
      aria-current={active ? "page" : undefined}
      aria-expanded={expanded}
      title={inTree ? label : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      style={inTree ? { paddingLeft: `${0.75 + depth * 0.875}rem` } : undefined}
      className={cn(
        "group/row relative isolate flex w-full min-w-0 items-center rounded-md -outline-offset-2 transition-colors duration-150 select-none hover:text-foreground",
        collapsed ? "h-13 flex-col justify-center gap-1 text-meta" : "h-8.5 gap-2.75 pr-3",
        !collapsed && !inTree && "pl-3",
        active || strong ? "text-foreground" : "text-muted-foreground",
        active && "font-medium",
        !active && "hover:bg-foreground/5",
      )}
    >
      {active && <Highlight group={group} />}
      <span
        className={cn(
          "relative grid size-4.5 shrink-0 place-items-center transition-[scale] duration-150 group-hover/row:scale-110 [&_svg]:stroke-[1.75]",
          inTree ? "[&_svg]:size-4" : "[&_svg]:size-4.5",
        )}
      >
        {icon}
      </span>
      <span className={cn("relative max-w-full truncate", !collapsed && "flex-1 text-left")}>{label}</span>
      {count > 0 && (
        <span aria-hidden className={cn("relative text-meta tabular-nums", collapsed && "absolute top-1 left-[calc(50%+0.75rem)]")}>
          {count}
        </span>
      )}
    </button>
  );
}

type TreeRowProps = SidebarRowProps & {
  depth: number;
  menu: () => MenuItem[];
  /** Undefined when it can hold nothing. */
  open?: boolean;
  onToggle?: () => void;
};

/** A row with a menu, and an arrow that opens what is inside it. Left and right do the same. */
export function TreeRow({ menu, open, onToggle, onKeyDown, ...row }: TreeRowProps) {
  return (
    <ContextMenu items={menu()}>
      <div className="group/tree relative">
        <SidebarRow
          {...row}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if ((event.key === "ArrowRight" && open === false) || (event.key === "ArrowLeft" && open)) {
              event.preventDefault();
              onToggle?.();
            }
          }}
        />
        {onToggle && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? `Close ${row.label}` : `Open ${row.label}`}
            onClick={onToggle}
            className={cn(
              "press absolute top-1/2 right-1.5 grid size-5.5 -translate-y-1/2 place-items-center rounded-sm text-muted-foreground opacity-0 group-hover/tree:opacity-100 hover:bg-foreground/10 hover:text-foreground",
              open === false && "opacity-100",
            )}
          >
            <ChevronRight aria-hidden className={cn("size-3.5 transition-[rotate] duration-150", open && "rotate-90")} />
          </button>
        )}
      </div>
    </ContextMenu>
  );
}

type SidebarGroupProps = { label: string; add?: { label: string; onSelect: () => void }; children: ReactNode };

export function SidebarGroup({ label, add, children }: SidebarGroupProps) {
  const [open, setOpen] = useState(true);
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-0.75 pt-2.5">
      <div className="flex h-7 items-center justify-between pr-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex h-7 items-center gap-1.5 rounded-md px-3 text-meta text-muted-foreground transition-colors duration-150 -outline-offset-2 hover:text-foreground"
        >
          {label}
          <ChevronDown aria-hidden className={cn("size-3.5 transition-[rotate] duration-150", !open && "-rotate-90")} />
        </button>
        {add && <IconButton icon={Plus} label={add.label} size="sm" onClick={add.onSelect} />}
      </div>
      {open && children}
    </section>
  );
}

/** Up and down walk through the rows, so the tree needs no long row of Tab presses. */
export function stepThroughRows(event: KeyboardEvent<HTMLElement>) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!by || event.ctrlKey || event.defaultPrevented) return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not([tabindex='-1'])")];
  const next = rows[rows.indexOf(document.activeElement as HTMLElement) + by];
  event.preventDefault();
  next?.focus();
}
