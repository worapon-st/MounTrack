import { Check, X } from "lucide-react";
import { AgentButton, SuggestionChip } from "@/components/agent/suggestion";
import { IconButton } from "@/components/ui/icon-button";
import { useAgent } from "@/features/agent/agent-context";
import { groupSuggestions } from "@/features/agent/describe";
import { useShell } from "@/features/shell/shell-context";
import { useToday } from "@/lib/use-today";

/** What the agent would make of a note. */
export function NoteSuggestions({ id }: { id: string }) {
  const { workspace } = useShell();
  const { waiting, approve, reject } = useAgent();
  const today = useToday();
  const own = waiting.notes.get(id);
  if (!own) return null;
  return groupSuggestions(own, workspace, today).map(({ key, icon: Icon, short, reason, suggestions }) => {
    const [first] = suggestions;
    const old = first?.outOfDate ?? null;
    return (
      <div key={key} title={old ?? reason} className="flex flex-wrap items-center gap-2">
        {old ? <span className="text-meta text-muted-foreground">Suggestion out of date. {old}</span> : (
          <>
            <SuggestionChip icon={<Icon aria-hidden />} className="min-h-7 px-2">
              {short}: {first?.title}
            </SuggestionChip>
            <AgentButton size="sm" onClick={() => approve(suggestions)}>
              <Check /> Approve
            </AgentButton>
          </>
        )}
        <IconButton icon={X} size="sm" variant="outline" label={old ? "Dismiss the suggestion" : "Reject the suggestion"} onClick={() => reject(suggestions)} />
      </div>
    );
  });
}
