import { Moon, PanelLeft, Plus, Search, Sun } from "lucide-react";
import { motion } from "motion/react";
import { useMemo, type KeyboardEvent } from "react";
import { BrandMark } from "@/components/agent/brand-mark";
import { deleteItems } from "@/features/places/delete-items";
import { favouriteItem, placeMenu } from "@/features/places/place-menu";
import type { Scope } from "@/features/data/workspace";
import { activeTarget, tabKey } from "@/features/tabs/tabs";
import { existsIn, isItem, labelOf, pages, TargetIcon, type ItemTarget } from "@/features/tabs/targets";
import { dueBy } from "@/features/today/due-by";
import { cn } from "@/lib/cn";
import { useTiming } from "@/lib/motion";
import { useToday } from "@/lib/use-today";
import { useShell } from "./shell-context";
import { SidebarGroup, SidebarRow, TreeRow } from "./sidebar-row";

const mainPages = ["today", "projects", "docs", "graph", "chat"] as const;

export function Sidebar() {
  const shell = useShell();
  const { sidebarCollapsed: collapsed, settings, workspace, favourites } = shell;
  const today = useToday();
  const dueToday = useMemo(() => dueBy(workspace, today).length, [workspace, today]);
  const active = tabKey(activeTarget(shell.tabs));
  const dark = settings.theme === "dark";

  const pageRow = (kind: (typeof mainPages)[number] | "trash" | "settings") => {
    const { icon: Icon, label } = pages[kind];
    return (
      <SidebarRow
        key={kind}
        collapsed={collapsed}
        icon={<Icon aria-hidden />}
        label={label}
        active={active === kind}
        count={kind === "today" ? dueToday : 0}
        onClick={() => shell.open({ kind })}
      />
    );
  };

  return (
    <motion.nav
      aria-label="Main"
      initial={false}
      animate={{ width: collapsed ? 76 : 236 }}
      transition={useTiming("sidebar")}
      onKeyDown={stepThroughRows}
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

        <motion.div
          layoutScroll
          className="scroll-quiet -mx-2 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-0.75 overflow-x-hidden overflow-y-auto mask-b-from-[calc(100%-1.5rem)] px-2 pb-6"
        >
          <SidebarRow
            strong
            collapsed={collapsed}
            icon={<PanelLeft aria-hidden />}
            label={collapsed ? "Expand" : "Collapse"}
            expanded={!collapsed}
            onClick={shell.toggleSidebar}
          />
          <SidebarRow
            strong
            collapsed={collapsed}
            icon={<Search aria-hidden />}
            label="Find"
            onClick={() => shell.setOverlay({ kind: "palette" })}
          />
          {mainPages.map(pageRow)}
          {!collapsed && favourites.some((target) => existsIn(workspace, target)) && (
            <SidebarGroup label="Favourites">
              {favourites
                .filter(isItem)
                .filter((target) => existsIn(workspace, target))
                .map((target) => (
                  <FavouriteRow key={tabKey(target)} target={target} />
                ))}
            </SidebarGroup>
          )}
          {!collapsed && <Spaces active={active} />}
          <div className={cn(!collapsed && "pt-2")}>{pageRow("trash")}</div>
        </motion.div>

        {pageRow("settings")}
        <SidebarRow
          strong
          collapsed={collapsed}
          icon={dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
          label={dark ? "Light" : "Dark"}
          description={dark ? "Use the light theme" : "Use the dark theme"}
          onClick={() => shell.changeSettings({ theme: dark ? "light" : "dark" })}
        />
      </div>
    </motion.nav>
  );
}

/** A favourite is a second way to an item, so it is never marked as the place I am in. */
function FavouriteRow({ target }: { target: ItemTarget }) {
  const shell = useShell();
  const menu = () => (target.kind === "task" ? [favouriteItem(shell, target)] : placeMenu(shell, target));
  return (
    <TreeRow
      depth={0}
      icon={<TargetIcon target={target} workspace={shell.workspace} />}
      label={labelOf(target, shell.workspace)}
      menu={menu}
      onClick={() => shell.open(target)}
    />
  );
}

function Spaces({ active }: { active: string }) {
  const shell = useShell();
  const { spaces, folders, lists } = shell.workspace.structure;
  const closed = new Set(shell.settings.closed);
  const createSpace = () => shell.setOverlay({ kind: "newSpace", name: "" });

  function toggle(id: string) {
    const others = shell.settings.closed.filter((other) => other !== id);
    shell.changeSettings({ closed: closed.has(id) ? others : [...others, id] });
  }

  const row = (place: Scope, depth: number, hasContent: boolean) => (
    <TreeRow
      key={place.id}
      depth={depth}
      icon={<TargetIcon target={place} workspace={shell.workspace} />}
      label={labelOf(place, shell.workspace)}
      active={active === tabKey(place)}
      menu={() => placeMenu(shell, place)}
      onClick={() => shell.open(place)}
      onKeyDown={(event) => {
        if (event.key === "F2") shell.setOverlay({ kind: "rename", item: place });
        else if (event.key === "Delete") deleteItems(shell, [place]);
        else return;
        event.preventDefault();
      }}
      {...(hasContent && { open: !closed.has(place.id), onToggle: () => toggle(place.id) })}
    />
  );
  const listRows = (inside: typeof lists, depth: number) => inside.map((list) => row({ kind: "list", id: list.id }, depth, false));

  return (
    <SidebarGroup label="Spaces" add={{ label: "Create space", onSelect: createSpace }}>
      {spaces.map((space) => {
        const ownFolders = folders.filter((folder) => folder.spaceId === space.id);
        const ownLists = lists.filter((list) => list.spaceId === space.id);
        return [
          row({ kind: "space", id: space.id }, 0, ownFolders.length + ownLists.length > 0),
          !closed.has(space.id) && [
            ownFolders.map((folder) => {
              const inside = ownLists.filter((list) => list.folderId === folder.id);
              return [
                row({ kind: "folder", id: folder.id }, 1, inside.length > 0),
                !closed.has(folder.id) && listRows(inside, 2),
              ];
            }),
            listRows(ownLists.filter((list) => list.folderId === null), 1),
          ],
        ];
      })}
      {spaces.length === 0 && (
        <SidebarRow depth={0} icon={<Plus aria-hidden />} label="Create your first space" onClick={createSpace} />
      )}
    </SidebarGroup>
  );
}

/** Up and down walk through the rows, so the tree needs no long row of Tab presses. */
function stepThroughRows(event: KeyboardEvent<HTMLElement>) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!by || event.ctrlKey || event.defaultPrevented) return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not([tabindex='-1'])")];
  const next = rows[rows.indexOf(document.activeElement as HTMLElement) + by];
  event.preventDefault();
  next?.focus();
}
