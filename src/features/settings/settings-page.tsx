import { useMutation } from "@tanstack/react-query";
import { FolderOutput, HardDrive } from "lucide-react";
import type { ReactNode } from "react";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { BackupList } from "@/features/backups/backup-list";
import { useBackupActions, useBackups } from "@/features/backups/use-backups";
import { CaptureKeySetting } from "@/features/capture/capture-key-setting";
import { TagList } from "@/features/setup/tag-list";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { formatMoment } from "@/lib/date";
import { AgentSettings } from "./agent-settings";

const themes = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
] as const;

export function SettingsPage() {
  const { settings, changeSettings } = useShell();
  return (
    <Page title="Settings">
      <div className="grid max-w-180 gap-9">
        <Section title="Appearance">
          <Line label="Theme">
            <Segmented label="Theme" value={settings.theme} onValueChange={(theme) => changeSettings({ theme })} options={themes} />
          </Line>
        </Section>
        <Section title="Agent" id="agent-settings">
          <AgentSettings />
        </Section>
        <Section title="Quick capture">
          <p className="max-w-150 text-muted-foreground">
            These keys open a small window over any program, to write a note or a task. They work while Workbench is open, also when
            it is minimised.
          </p>
          <CaptureKeySetting />
        </Section>
        <Section title="Tags">
          <TagList />
        </Section>
        <Backups />
        <Export />
      </div>
    </Page>
  );
}

function Backups() {
  const { data } = useBackups();
  const { make, chooseFolder, useDefaultFolder } = useBackupActions();
  if (!data) return null;
  const last = data.backups[0];
  const problem = [make, chooseFolder, useDefaultFolder].find((action) => action.error)?.error?.message ?? data.problem;
  return (
    <Section title="Backups">
      <p className="max-w-150 text-muted-foreground">
        Workbench saves a copy when it starts and once a day, and keeps the last 14. There is only one copy of your data on
        this computer, so a folder on another drive is safest.
      </p>
      {problem && (
        <p role="alert" className="rounded-lg border px-4 py-2.5 wrap-anywhere text-destructive">
          {problem}
        </p>
      )}
      <Line label="Folder">
        <span className="min-w-0 flex-1 wrap-anywhere">{data.folder}</span>
        <Button onClick={() => chooseFolder.mutate()}>Change folder</Button>
        {!data.isDefaultFolder && <Button onClick={() => useDefaultFolder.mutate()}>Use the default</Button>}
      </Line>
      <Line label="Last backup">
        <span className="min-w-0 flex-1 tabular-nums">{last ? formatMoment(last.madeAt) : "None yet"}</span>
        <Button disabled={make.isPending} onClick={() => make.mutate()}>
          <HardDrive /> Back up now
        </Button>
      </Line>
      <h3 className="pt-2 font-medium">Go back to a backup</h3>
      <BackupList />
    </Section>
  );
}

/** My data in files that other programs read. */
function Export() {
  const run = useMutation({ mutationFn: () => api.files.export() });
  const { data, error } = run;
  return (
    <Section title="Export">
      <p className="max-w-150 text-muted-foreground">
        Every doc and task becomes a Markdown file, with links that work in Obsidian. All of the data is also written to one JSON
        file.
      </p>
      {error && (
        <p role="alert" className="rounded-lg border px-4 py-2.5 wrap-anywhere text-destructive">
          {error.message}
        </p>
      )}
      <Line label="Files">
        <span role="status" className="min-w-0 flex-1 wrap-anywhere">
          {data ? `${count(data.docs, "doc")} and ${count(data.tasks, "task")} are in ${data.folder}` : "Nothing exported since you opened the app"}
        </span>
        <Button disabled={run.isPending} onClick={() => run.mutate()}>
          <FolderOutput /> Export
        </Button>
      </Line>
    </Section>
  );
}

const count = (many: number, word: string) => `${many.toLocaleString()} ${word}${many === 1 ? "" : "s"}`;

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} aria-label={title} className="grid gap-3">
      <h2 className="text-section">{title}</h2>
      {children}
    </section>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-8.5 items-center gap-2.5">
      <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}
