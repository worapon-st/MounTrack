import { HardDrive } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { BackupList } from "@/features/backups/backup-list";
import { useBackupActions, useBackups } from "@/features/backups/use-backups";
import { TagList } from "@/features/setup/tag-list";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { formatMoment } from "@/lib/date";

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
        <Section title="Tags">
          <TagList />
        </Section>
        <Backups />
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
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
