import { ChevronDown, Layers, Moon, PanelLeft, Plus, Search, Sun, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { BrandMark } from "@/components/agent/brand-mark";
import { IconButton } from "@/components/ui/icon-button";
import { activeTarget, tabKey } from "@/features/tabs/tabs";
import { pages } from "@/features/tabs/targets";
import { cn } from "@/lib/cn";
import { useTiming } from "@/lib/motion";
import { Highlight } from "./highlight";
import { useShell } from "./shell-context";

const mainPages = ["today", "projects", "docs", "graph", "chat"] as const;

export function Sidebar() {
  const shell = useShell();
  const { sidebarCollapsed: collapsed, settings } = shell;
  const active = tabKey(activeTarget(shell.tabs));
  const dark = settings.theme === "dark";
  const row = { collapsed };

  const pageRow = (kind: (typeof mainPages)[number] | "trash") => (
    <Row
      {...row}
      key={kind}
      icon={pages[kind].icon}
      label={pages[kind].label}
      active={active === kind}
      onClick={() => shell.open({ kind })}
    />
  );

  return (
    <motion.nav
      aria-label="Main"
      initial={false}
      animate={{ width: collapsed ? 76 : 236 }}
      transition={useTiming("sidebar")}
      className="flex h-full shrink-0 flex-col overflow-hidden"
    >
      <div className={cn("flex min-h-0 flex-1 flex-col px-2 pb-3", collapsed ? "w-19" : "w-59")}>
        <div
          data-tauri-drag-region
          className={cn("flex h-15.5 shrink-0 items-center gap-2.5 pt-2", collapsed ? "justify-center" : "px-2.5")}
        >
          <span className="pointer-events-none">
            <BrandMark />
          </span>
          {!collapsed && <span className="pointer-events-none text-body font-semibold">Workbench</span>}
        </div>

        <motion.div layoutScroll className="scroll-quiet -mx-2 grid min-h-0 flex-1 content-start gap-0.75 overflow-y-auto mask-b-from-[calc(100%-1.5rem)] px-2 pb-6">
          <Row
            {...row}
            strong
            icon={PanelLeft}
            label={collapsed ? "Expand" : "Collapse"}
            expanded={!collapsed}
            onClick={shell.toggleSidebar}
          />
          <Row {...row} strong icon={Search} label="Find" onClick={() => shell.setOverlay({ kind: "palette" })} />
          {mainPages.map(pageRow)}

          {!collapsed && (
            <Group label="Spaces" onAdd={() => shell.setOverlay({ kind: "newSpace", name: "" })} addLabel="Create space">
              {shell.spaces.map((space) => (
                <Row
                  {...row}
                  small
                  key={space.id}
                  icon={Layers}
                  label={space.name}
                  active={active === tabKey({ kind: "space", id: space.id })}
                  onClick={() => shell.open({ kind: "space", id: space.id })}
                />
              ))}
              {shell.spaces.length === 0 && (
                <Row
                  {...row}
                  small
                  icon={Plus}
                  label="Create your first space"
                  onClick={() => shell.setOverlay({ kind: "newSpace", name: "" })}
                />
              )}
            </Group>
          )}
          <div className={cn(!collapsed && "pt-2")}>{pageRow("trash")}</div>
        </motion.div>

        <Row
          {...row}
          icon={pages.settings.icon}
          label={pages.settings.label}
          active={active === "settings"}
          onClick={() => shell.open({ kind: "settings" })}
        />
        <Row
          {...row}
          strong
          icon={dark ? Sun : Moon}
          label={dark ? "Light" : "Dark"}
          description={dark ? "Use the light theme" : "Use the dark theme"}
          onClick={() => shell.changeSettings({ theme: dark ? "light" : "dark" })}
        />
      </div>
    </motion.nav>
  );
}

type RowProps = {
  icon: LucideIcon;
  label: string;
  /** A fuller name for screen readers when the label is one word. */
  description?: string;
  collapsed: boolean;
  active?: boolean;
  /** An action, not a place. */
  strong?: boolean;
  small?: boolean;
  expanded?: boolean;
  onClick: () => void;
};

function Row({ icon: Icon, label, description, collapsed, active, strong, small, expanded, onClick }: RowProps) {
  return (
    <button
      type="button"
      aria-label={description}
      aria-current={active ? "page" : undefined}
      aria-expanded={expanded}
      title={small ? label : undefined}
      onClick={onClick}
      className={cn(
        "group/row relative flex w-full min-w-0 items-center rounded-md -outline-offset-2 transition-colors duration-150 select-none hover:text-foreground",
        collapsed ? "h-13 flex-col justify-center gap-1 text-meta" : "h-8.5 gap-2.75 px-3",
        active || strong ? "text-foreground" : "text-muted-foreground",
        active && "font-medium",
        !active && "hover:bg-foreground/5",
      )}
    >
      {active && <Highlight group="sidebar" />}
      <span className="relative grid size-4.5 shrink-0 place-items-center">
        <Icon
          aria-hidden
          className={cn(
            "stroke-[1.75] transition-[scale] duration-150 group-hover/row:scale-110",
            small ? "size-4" : "size-4.5",
          )}
        />
      </span>
      <span className="relative max-w-full truncate">{label}</span>
    </button>
  );
}

type GroupProps = { label: string; addLabel: string; onAdd: () => void; children: ReactNode };

function Group({ label, addLabel, onAdd, children }: GroupProps) {
  const [open, setOpen] = useState(true);
  return (
    <section className="grid gap-0.75 pt-2.5">
      <div className="flex items-center justify-between pr-1">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex h-7 items-center gap-1.5 rounded-md px-3 text-meta text-muted-foreground transition-colors duration-150 -outline-offset-2 hover:text-foreground"
        >
          {label}
          <ChevronDown aria-hidden className={cn("size-3.5 transition-[rotate] duration-150", !open && "-rotate-90")} />
        </button>
        <IconButton icon={Plus} label={addLabel} size="sm" onClick={onAdd} />
      </div>
      {open && children}
    </section>
  );
}
