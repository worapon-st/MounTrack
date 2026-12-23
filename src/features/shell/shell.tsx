import { useState, useSyncExternalStore, type ReactNode } from "react";
import type { TabTarget } from "@/api";
import { ErrorState, Loading } from "@/components/ui/state";
import { BackupList } from "@/features/backups/backup-list";
import { ComponentsPage } from "@/features/components/components-page";
import { Palette } from "@/features/palette/palette";
import { SettingsPage } from "@/features/settings/settings-page";
import { useSettings } from "@/features/settings/use-settings";
import { buildCommands } from "@/features/shortcuts/commands";
import { ShortcutsDialog } from "@/features/shortcuts/shortcuts-dialog";
import { useShortcuts } from "@/features/shortcuts/use-shortcuts";
import { NewSpaceDialog } from "@/features/spaces/new-space-dialog";
import { ProjectsPage } from "@/features/spaces/projects-page";
import { SpacePage } from "@/features/spaces/space-page";
import { useSpaces } from "@/features/spaces/use-spaces";
import { TabStrip } from "@/features/tabs/tab-strip";
import { activeTarget, openTab, tabKey } from "@/features/tabs/tabs";
import { describeTarget } from "@/features/tabs/targets";
import { useTabs } from "@/features/tabs/use-tabs";
import { TodayPage } from "@/features/today/today-page";
import { PlannedPage } from "./planned-page";
import { ShellContext, type Overlay, type Shell as ShellValue } from "./shell-context";
import { Sidebar } from "./sidebar";
import { WindowButtons } from "./window-buttons";

/** Loads what the window needs, then shows it, or says why it cannot. */
export function Shell() {
  const spaces = useSpaces();
  const tabs = useTabs();
  const settings = useSettings();
  const queries = [settings.query, tabs.query, spaces];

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
  if (!settings.query.data || !tabs.query.data || !spaces.data) {
    return (
      <Startup>
        <Loading label="Opening your workspace" />
      </Startup>
    );
  }
  return (
    <Workspace
      spaces={spaces.data}
      tabs={tabs.query.data}
      changeTabs={tabs.change}
      settings={settings.query.data}
      changeSettings={settings.change}
      saveFailed={Boolean(tabs.saveError ?? settings.saveError)}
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

type WorkspaceProps = Pick<ShellValue, "spaces" | "tabs" | "changeTabs" | "settings" | "changeSettings"> & {
  saveFailed: boolean;
};

function Workspace({ saveFailed, ...data }: WorkspaceProps) {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const sidebar = useSidebar(data.settings.sidebarCollapsed, (sidebarCollapsed) =>
    data.changeSettings({ sidebarCollapsed }),
  );
  const shell: ShellValue = {
    ...data,
    open: (target) => data.changeTabs((open) => openTab(open, target)),
    sidebarCollapsed: sidebar.collapsed,
    toggleSidebar: sidebar.toggle,
    overlay,
    setOverlay,
  };
  const commands = buildCommands(shell);
  useShortcuts(commands, overlay);

  const target = activeTarget(shell.tabs);
  const { label } = describeTarget(target, shell.spaces);
  const close = () => setOverlay(null);
  const openSpace = (id: string) => shell.open({ kind: "space", id });

  return (
    <ShellContext value={shell}>
      <div className="flex h-full">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TabStrip />
          {saveFailed && (
            <p role="alert" className="mr-2 mb-2 rounded-lg border bg-background px-4 py-2.5 text-destructive">
              Your open tabs and settings are not being saved. Check that the disk has free space.
            </p>
          )}
          <div key={tabKey(target)} role="tabpanel" aria-label={label} className="flex min-h-0 flex-1 gap-2 pr-2 pb-2">
            <View target={target} />
          </div>
        </div>
      </div>

      {overlay?.kind === "palette" && (
        <Palette
          commands={commands}
          spaces={shell.spaces}
          onOpenSpace={openSpace}
          onCreateSpace={(name) => setOverlay({ kind: "newSpace", name })}
          onClose={close}
        />
      )}
      {overlay?.kind === "shortcuts" && <ShortcutsDialog commands={commands} onClose={close} />}
      {overlay?.kind === "newSpace" && (
        <NewSpaceDialog
          initialName={overlay.name}
          onClose={close}
          onCreated={(space) => {
            close();
            openSpace(space.id);
          }}
        />
      )}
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
      return <SpacePage id={target.id} />;
    case "settings":
      return <SettingsPage />;
    case "components":
      return <ComponentsPage />;
    default:
      return <PlannedPage kind={target.kind} />;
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
