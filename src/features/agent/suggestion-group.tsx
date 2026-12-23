import { Check, RotateCcw, X } from "lucide-react";
import type { ReactNode } from "react";
import type { Suggestion as Suggested } from "@/api";
import { AgentButton, SuggestedText, Suggestion, SuggestionChip } from "@/components/agent/suggestion";
import { Button } from "@/components/ui/button";
import { LightText } from "@/components/ui/light-text";
import { useShell } from "@/features/shell/shell-context";
import { openLink } from "@/features/task/use-changes";
import { cn } from "@/lib/cn";
import { useToday } from "@/lib/use-today";
import { useAgent } from "./agent-context";
import { changesOf, groupSuggestions, writingOf, type SuggestionGroup } from "./describe";
import { ItemLink, useOpenItem } from "./item-link";
import { openAgent } from "./panel-store";

/** Suggestions with what they change, as one thing to decide for each kind. */
export function SuggestionGroups({ suggestions, boxed = false }: { suggestions: readonly Suggested[]; /** Each in a frame of its own, between other text. */ boxed?: boolean }) {
  const { workspace } = useShell();
  const today = useToday();
  const groups = groupSuggestions(suggestions, workspace, today);
  return (
    <ul className={cn("grid grid-cols-1", boxed && "gap-2.5")}>
      {groups.map((group) =>
        boxed ? (
          <li key={group.key}>
            <Suggestion className="p-3">
              <Group group={group} />
            </Suggestion>
          </li>
        ) : (
          <li key={group.key} className="border-t py-4 last:border-b">
            <Group group={group} />
          </li>
        ),
      )}
    </ul>
  );
}

function Group({ group: { suggestions, ...whole } }: { group: SuggestionGroup }) {
  const { workspace } = useShell();
  const today = useToday();
  const { approve, reject } = useAgent();
  const fits = suggestions.filter(({ outOfDate }) => outOfDate === null);
  const old = suggestions.filter(({ outOfDate }) => outOfDate !== null);
  // The title counts only what can still be approved.
  const { icon: Icon, title, reason } = (fits.length > 0 && old.length > 0 && groupSuggestions(fits, workspace, today)[0]) || whole;
  return (
    <section aria-label={title} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5">
      <SuggestedText className="pt-0.5">
        <Icon aria-hidden className="size-4 stroke-[1.75]" />
      </SuggestedText>
      <div className="grid min-w-0 grid-cols-1 gap-2.5">
        <div>
          <h3 className="font-medium wrap-anywhere">{title}</h3>
          {reason && <p className="wrap-anywhere text-muted-foreground">{reason}</p>}
        </div>
        {fits.length > 0 && <What suggestions={fits} />}
        {fits.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <AgentButton size="sm" onClick={() => approve(fits)}>
              <Check /> {fits.length === 1 ? "Approve" : fits.length === 2 ? "Approve both" : `Approve all ${fits.length}`}
            </AgentButton>
            <Button size="sm" onClick={() => reject(fits)}>
              <X /> Reject
            </Button>
          </div>
        )}
        {old.length > 0 && <OutOfDate suggestions={old} named={suggestions.length > 1} />}
      </div>
    </section>
  );
}

/** Why these cannot be approved, with what can be done instead. */
export function OutOfDate({ suggestions, named = false }: { suggestions: readonly Suggested[]; named?: boolean }) {
  const { reject } = useAgent();
  const again = () => {
    const names = [...new Set(suggestions.map(({ title }) => `“${title}”`))].join(", ");
    openAgent({ conversation: suggestions[0]?.conversation ?? null, draft: `I changed ${names} since. Look again and suggest what still fits.` });
  };
  return (
    <div className="grid justify-items-start gap-2">
      {suggestions.map(({ id, title, outOfDate }) => (
        <p key={id} className="wrap-anywhere text-muted-foreground">
          <span className="font-medium text-foreground">Out of date{named && `: ${title}`}.</span> {outOfDate}
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={again}>
          <RotateCcw /> Ask again
        </Button>
        <Button size="sm" variant="ghost" onClick={() => reject(suggestions)}>
          <X /> Dismiss
        </Button>
      </div>
    </div>
  );
}

/** The change itself: dates from and to, names of what is new, or the text it would write. */
function What({ suggestions }: { suggestions: readonly Suggested[] }) {
  const { workspace } = useShell();
  const today = useToday();
  const open = useOpenItem();
  const [first] = suggestions;
  if (!first) return null;

  if (first.action.kind === "editTasks") {
    return (
      <ul className="grid grid-cols-1 gap-1.5">
        {suggestions.map((suggestion) => (
          <li key={suggestion.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {suggestions.length > 1 && (
              <button type="button" title={suggestion.title} onClick={() => suggestion.item && open(suggestion.item)} className="min-w-0 flex-1 basis-32 truncate rounded-sm text-left underline-offset-4 hover:underline">
                {suggestion.title}
              </button>
            )}
            <Changes suggestion={suggestion} />
            <Writing suggestion={suggestion} />
          </li>
        ))}
      </ul>
    );
  }
  if (first.action.kind === "createTask" || first.action.kind === "messageToTask") {
    return (
      <ul className="flex flex-wrap gap-2">
        {suggestions.map((suggestion) => (
          <li key={suggestion.id} className="flex max-w-full flex-wrap items-center gap-2">
            {(suggestions.length > 1 || first.action.kind === "messageToTask" || (first.action.kind === "createTask" && first.action.parentId !== null)) && <SuggestionChip icon={null}>{suggestion.title}</SuggestionChip>}
            {suggestions.length === 1 &&
              changesOf(suggestion, workspace, today).map(({ icon: Icon, name, to }) => (
                <SuggestionChip key={`${name} ${to}`} icon={<Icon aria-hidden />}>
                  <span className="sr-only">{name}: </span>
                  {to}
                </SuggestionChip>
              ))}
          </li>
        ))}
      </ul>
    );
  }
  return <Writing suggestion={first} />;
}

/** What a task has now, struck through, and what it would have. */
export function Changes({ suggestion }: { suggestion: Suggested }) {
  const { workspace } = useShell();
  const today = useToday();
  return changesOf(suggestion, workspace, today).map(({ icon: Icon, name, from, to }) => (
    <span key={`${name} ${to}`} className="inline-flex max-w-full min-w-0 items-center gap-2 text-meta tabular-nums">
      <span className="sr-only">{name}: </span>
      {from !== null && (
        <s className="truncate text-muted-foreground">
          <span className="sr-only">from </span>
          {from}
        </s>
      )}
      <SuggestionChip icon={<Icon aria-hidden />}>
        {from !== null && <span className="sr-only">to </span>}
        {to}
      </SuggestionChip>
    </span>
  ));
}

/** The text it would write, as it would look. */
export function Writing({ suggestion, whole = false }: { suggestion: Suggested; whole?: boolean }) {
  const text = writingOf(suggestion);
  if (!text.trim()) return null;
  return (
    <SuggestedText className={cn("block min-w-0 basis-full", !whole && "scroll-quiet max-h-56 overflow-y-auto")} {...(!whole && { tabIndex: 0, role: "group", "aria-label": "The new text" })}>
      <Prose text={text} />
    </SuggestedText>
  );
}

/** Text of the agent, with links to my items. */
export function Prose({ text }: { text: string }): ReactNode {
  return <LightText text={text} onOpenLink={openLink} item={(target) => <ItemLink target={target} />} />;
}
