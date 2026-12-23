import { Segmented } from "@/components/ui/segmented";
import { CloudNotice, ModelChip, placeIcon, placeName } from "@/features/agent/model-chip";
import { ScopeList } from "@/features/agent/scope-list";
import { useShell } from "@/features/shell/shell-context";

const places = (["local", "cloud"] as const).map((value) => ({ value, label: placeName[value], icon: placeIcon[value] }));

/** Beside Chat: where the agent runs and what it can see. */
export function AgentSide() {
  const { settings, changeSettings } = useShell();
  const { ai } = settings;
  return (
    <aside aria-label="Agent" className="scroll-quiet hidden w-66 shrink-0 grid-cols-1 content-start gap-7 overflow-y-auto rounded-xl border bg-background px-5 pt-5 pb-5 @min-[60rem]/chat:grid">
      <section>
        <h2 className="pb-2.5 text-section">Where it runs</h2>
        <Segmented className="flex *:flex-1" label="Where the agent runs" value={ai.place} onValueChange={(place) => changeSettings({ ai: { ...ai, place } })} options={places} />
        <div className="pt-2.5">
          <ModelChip className="-ml-1.5 max-w-full" />
          {ai.place === "local" ? <p className="text-meta text-muted-foreground">Local model: nothing leaves this computer.</p> : <CloudNotice />}
        </div>
      </section>
      <section>
        <h2 className="pb-1.5 text-section">It can see</h2>
        <div className="-mx-2.5">
          <ScopeList />
        </div>
      </section>
      <p className="border-t pt-4 text-meta text-muted-foreground">It can suggest changes. It can never delete anything.</p>
    </aside>
  );
}
