import { FolderOpen } from "lucide-react";
import { useState } from "react";
import { api, type BackupReason } from "@/api";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { formatMoment } from "@/lib/date";
import { useBackupActions, useBackups } from "./use-backups";

const reasons: Record<BackupReason, string> = {
  automatic: "Automatic",
  beforeUpdate: "Before an update",
  beforeRestore: "Before a restore",
};

const size = (bytes: number) => `${(bytes / 1_000_000).toLocaleString("en-GB", { maximumFractionDigits: 1 })} MB`;

/** Every backup, newest first, each with a way back to it. */
export function BackupList() {
  const { data } = useBackups();
  const { restore } = useBackupActions();
  const [chosen, setChosen] = useState<{ path: string; name: string } | null>(null);
  if (!data) return null;

  return (
    <div className="grid gap-3">
      <ul className="border-t">
        {data.backups.map(({ path, madeAt, reason, bytes }) => (
          <li key={path} className="flex min-h-11.5 items-center gap-4 border-b py-1.5">
            <span className="min-w-0 flex-1 truncate font-medium tabular-nums" title={path}>
              {formatMoment(madeAt)}
            </span>
            <span className="text-meta text-muted-foreground">{reasons[reason]}</span>
            <span className="w-16 text-right text-meta text-muted-foreground tabular-nums">{size(bytes)}</span>
            <Button
              size="sm"
              aria-label={`Restore ${formatMoment(madeAt)}`}
              onClick={() => setChosen({ path, name: `the backup from ${formatMoment(madeAt)}` })}
            >
              Restore
            </Button>
          </li>
        ))}
        {data.backups.length === 0 && <li className="border-b py-3 text-muted-foreground">No backups yet.</li>}
      </ul>
      <Button
        className="justify-self-start"
        onClick={() => void api.backups.chooseFile().then((path) => path && setChosen({ path, name: path }))}
      >
        <FolderOpen /> Restore from a file
      </Button>
      {chosen && (
        <Confirm
          title="Restore this backup?"
          action="Replace my data"
          pending={restore.isPending}
          error={restore.error?.message}
          onConfirm={() => restore.mutate(chosen.path, { onSuccess: () => setChosen(null) })}
          onClose={() => {
            restore.reset();
            setChosen(null);
          }}
        >
          Everything in Workbench is replaced with {chosen.name}. Your data as it is now is saved as a backup first.
        </Confirm>
      )}
    </div>
  );
}
