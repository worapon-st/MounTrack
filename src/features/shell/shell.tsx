import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { TabTarget } from "@/api";
import { ErrorState, Loading } from "@/components/ui/state";
import { Toaster } from "@/components/ui/toast";
import { AgentProvider } from "@/features/agent/agent-context";
import { AgentPanel } from "@/features/agent/agent-panel";
import { BackupList } from "@/features/backups/backup-list";
import { useCaptureWindow } from "@/features/capture/use-capture-window";
import { ChatPage } from "@/features/chat/chat-page";
import { ComponentsPage } from "@/features/components/components-page";
import { structureQuery, tasksQuery } from "@/features/data/queries";
import { buildWorkspace } from "@/features/data/workspace";
import { createWriter } from "@/features/data/writer";
import { DocsPage } from "@/features/docs/docs-page";
import { GraphPage } from "@/features/graph/graph-page";
import { ProjectPage } from "@/features/project/project-page";
import { ProjectsPage } from "@/features/places/projects-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { useSettings } from "@/features/settings/use-settings";
import { buildCommands } from "@/features/shortcuts/commands";
import { useShortcuts } from "@/features/shortcuts/use-shortcuts";
import { TabStrip } from "@/features/tabs/tab-strip";
import { activeTarget, openTab, tabKey } from "@/features/tabs/tabs";
import { labelOf } from "@/features/tabs/targets";
import { useFavourites, useTabs } from "@/features/tabs/use-tabs";
import { TagPage } from "@/features/tag/tag-page";
import { TaskPage } from "@/features/task/task-page";
import { TodayPage } from "@/features/today/today-page";
import { TimePage } from "@/features/time/time-page";
import { TrashPage } from "@/features/trash/trash-page";
import { Overlays } from "./overlays";
import { ShellContext, type Overlay, type Shell as ShellValue } from "./shell-context";
import { Sidebar } from "./sidebar";
import { useSaveBeforeClose } from "./use-save-before-close";
import { WindowButtons } from "./window-buttons";

/** Loads what the window needs, then shows it, or says why it cannot. */
export function Shell() {
  const structure = useQuery(structureQuery);
  const tasks = useQuery(tasksQuery);
  const tabs = useTabs();
  const favourites = useFavourites();
  const settings = useSettings();
  const queries = [settings.query, tabs.query, favourites.query, structure, tasks];
  const workspace = useMemo(
    () => (structure.data && tasks.data ? buildWorkspace(structure.data, tasks.data) : null),
    [structure.data, tasks.data],
  );

  const failed = queries.find((query) => query.isError);
  if (failed?.error) {
    return (
      <Startup>
        <div className="grid w-full max-w-150 gap-8">
          <ErrorState
            title="Your data did not open"
            message={failed.error.message}
            onRetry={() => queries.forEach((query) => void query.refetch())}
          />
          <section>
            <h2 className="pb-2 text-section">Or go back to a backup</h2>
            <BackupList />
          </section>
        </div>
      </Startup>
    );
  }
  if (!settings.query.data || !tabs.query.data || !favourites.query.data || !workspace) {
    return (
      <Startup>
        <Loading label="Opening your workspace" />
      </Startup>
    );
  }
  return (
    <Window
      workspace={workspace}
      tabs={tabs.query.data}
      changeTabs={tabs.change}
      favourites={favourites.query.data}
      changeFavourites={favourites.change}
      settings={settings.query.data}
      changeSettings={settings.change}
      saveFailed={Boolean(tabs.saveError ?? favourites.saveError ?? settings.saveError)}
    />
  );
}

/** The window before there is a workspace. It can still be moved and closed. */
function Startup({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <div data-tauri-drag-region className="flex h-12.5 shrink-0 justify-end">
        <WindowButtons />
      </div>
      <main className="scroll-quiet grid min-h-0 flex-1 place-items-center overflow-y-auto px-8 pb-12.5">{children}</main>
    </div>
  );
}

type WindowProps = Pick<
  ShellValue,
  "workspace" | "tabs" | "changeTabs" | "favourites" | "changeFavourites" | "settings" | "changeSettings"
> & { saveFailed: boolean };

function Window({ saveFailed, ...data }: WindowProps) {
  const client = useQueryClient();
  const [writer] = useState(() => createWriter(client));
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  // `npm run measure` reads this. It is the moment my data is on screen.
  useEffect(() => void requestAnimationFrame(() => performance.mark("usable")), []);
  useSaveBeforeClose(writer.settled);
  const sidebar = useSidebar(data.settings.sidebarCollapsed, (sidebarCollapsed) =>
    data.changeSettings({ sidebarCollapsed }),
  );
  const shell: ShellValue = {
    ...data,
    ...writer,
    open: (target) => data.changeTabs((open) => openTab(open, target)),
    sidebarCollapsed: sidebar.collapsed,
    toggleSidebar: sidebar.toggle,
    overlay,
    setOverlay,
  };
  const commands = buildCommands(shell);
  useCaptureWindow(writer.hear, shell.open);
  useShortcuts(commands, overlay);
  const target = activeTarget(shell.tabs);

  return (
    <ShellContext value={shell}>
      <AgentProvider>
        <div className="flex h-full">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TabStrip />
            {saveFailed && (
              <p role="alert" className="mr-2 mb-2 rounded-lg border bg-background px-4 py-2.5 text-destructive">
                Your open tabs and settings are not being saved. Check that the disk has free space.
              </p>
            )}
            <div
              key={target.kind === "doc" ? "docs" : tabKey(target)}
              role="tabpanel"
              aria-label={labelOf(target, shell.workspace)}
              className="flex min-h-0 flex-1 gap-2 pr-2 pb-2 [&>aside]:order-2"
            >
              <View target={target} />
              <AgentPanel />
            </div>
          </div>
        </div>
        <Overlays commands={commands} />
        <Toaster />
      </AgentProvider>
    </ShellContext>
  );
}

function View({ target }: { target: TabTarget }) {
  switch (target.kind) {
    case "today":
      return <TodayPage />;
    case "projects":
      return <ProjectsPage />;
    case "space":
    case "folder":
    case "list":
      return <ProjectPage scope={target} />;
    case "task":
      return <TaskPage id={target.id} />;
    case "docs":
      return <DocsPage />;
    case "doc":
      return <DocsPage id={target.id} />;
    case "graph":
      return <GraphPage />;
    case "tag":
      return <TagPage key={target.id} id={target.id} />;
    case "time":
      return <TimePage />;
    case "trash":
      return <TrashPage />;
    case "settings":
      return <SettingsPage />;
    case "components":
      return <ComponentsPage />;
    case "chat":
      return <ChatPage />;
  }
}

const narrow = window.matchMedia("(max-width: 1199px)");
const watchNarrow = (notify: () => void) => {
  narrow.addEventListener("change", notify);
  return () => narrow.removeEventListener("change", notify);
};

/** A narrow window collapses the sidebar by itself. Opening it there is not remembered. */
function useSidebar(saved: boolean, save: (collapsed: boolean) => void) {
  const isNarrow = useSyncExternalStore(watchNarrow, () => narrow.matches);
  const [openedWhileNarrow, setOpenedWhileNarrow] = useState(false);
  if (!isNarrow && openedWhileNarrow) setOpenedWhileNarrow(false);
  return isNarrow
    ? { collapsed: !openedWhileNarrow, toggle: () => setOpenedWhileNarrow(!openedWhileNarrow) }
    : { collapsed: saved, toggle: () => save(!saved) };
}
