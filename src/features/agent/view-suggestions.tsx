import type { Suggestion } from "@/api";
import { SuggestionBar } from "@/components/agent/suggestion";
import { useAgent } from "./agent-context";

/** The bar over a view, with the number of suggestions in it. Nothing when there are none. */
export function ViewSuggestions({ suggestions, className }: { suggestions: readonly Suggestion[]; className?: string }) {
  const { approve, reject } = useAgent();
  const fits = suggestions.filter(({ outOfDate }) => outOfDate === null);
  if (fits.length === 0) return null;
  return <SuggestionBar count={fits.length} onApproveAll={() => approve(fits)} onRejectAll={() => reject(fits)} className={className} />;
}
