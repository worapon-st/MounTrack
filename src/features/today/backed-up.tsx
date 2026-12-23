import { HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBackups } from "@/features/backups/use-backups";
import { useShell } from "@/features/shell/shell-context";
import { formatMoment } from "@/lib/date";

/** When my data was last copied, or that something is wrong with it. Opens the settings. */
export function BackedUp() {
  const { open } = useShell();
  const { data } = useBackups();
  if (!data) return null;
  const [last] = data.backups;
  const text = data.problem ? "Backups need a look" : last ? `Backed up ${inSentence(formatMoment(last.madeAt))}` : "Not backed up yet";
  return (
    <Button
      size="sm"
      variant="ghost"
      className={data.problem ? "text-destructive" : "text-muted-foreground"}
      onClick={() => open({ kind: "settings" })}
    >
      <HardDrive /> {text}
    </Button>
  );
}

/** Today 08:00 becomes at 08:00. */
const inSentence = (moment: string) => moment.replace(/^Today /, "at ").replace(/^Yesterday/, "yesterday");
