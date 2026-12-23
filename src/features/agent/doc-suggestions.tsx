import { Check, X } from "lucide-react";
import type { Suggestion as Suggested } from "@/api";
import { AgentButton, Suggestion } from "@/components/agent/suggestion";
import { Button } from "@/components/ui/button";
import { useShell } from "@/features/shell/shell-context";
import { useAgent } from "./agent-context";
import { nameOf } from "./describe";
import { useOpenItem } from "./item-link";
import { OutOfDate, Writing } from "./suggestion-group";

/** Text that the agent would add at the end of a doc, where it would be. */
export function DocSuggestions({ docId }: { docId: string }) {
  const { waiting, approve, reject } = useAgent();
  const own = waiting.docs.get(docId) ?? [];
  if (own.length === 0) return null;
  return (
    <div className="mt-6 grid grid-cols-1 gap-3">
      {own.map((suggestion) => (
        <Suggestion key={suggestion.id} role="group" aria-label="Suggested text" className="grid grid-cols-1 gap-3 p-4">
          <Writing whole suggestion={suggestion} />
          {suggestion.outOfDate === null ? (
            <div className="flex flex-wrap items-center gap-2">
              <AgentButton size="sm" onClick={() => approve([suggestion])}>
                <Check /> Keep
              </AgentButton>
              <Button size="sm" onClick={() => reject([suggestion])}>
                <X /> Discard
              </Button>
              <Sources suggestion={suggestion} except={docId} />
            </div>
          ) : (
            <OutOfDate suggestions={[suggestion]} />
          )}
        </Suggestion>
      ))}
    </div>
  );
}

/** What it read before it wrote this. */
function Sources({ suggestion, except }: { suggestion: Suggested; except: string }) {
  const { workspace } = useShell();
  const open = useOpenItem();
  const sources = suggestion.sources.filter(({ id }) => id !== except);
  const [first] = sources;
  if (!first) return <p className="ml-auto min-w-0 text-meta text-muted-foreground">{suggestion.reason}</p>;
  return (
    <p className="ml-auto flex min-w-0 items-baseline gap-1 text-meta text-muted-foreground" title={suggestion.reason}>
      From
      <button type="button" onClick={() => open(first)} className="min-w-0 truncate rounded-sm underline underline-offset-4 hover:text-foreground">
        {nameOf(first, workspace)}
      </button>
      {sources.length > 1 && <span className="shrink-0">and {sources.length - 1} more</span>}
    </p>
  );
}
