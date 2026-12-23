import { Maximize2 } from "lucide-react";
import { AgentMark } from "@/components/agent/agent-mark";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";
import { useAgent } from "./agent-context";
import { AskField } from "./ask-field";
import { ModelChip } from "./model-chip";
import { openAgent, usePanel } from "./panel-store";
import { ScopePicker } from "./scope-list";

/** The start of the panel, at the bottom of a view. Sending a request opens it. */
export function AgentBar({ placeholder, sticky = false }: { placeholder: string; /** For a view that scrolls as a whole. */ sticky?: boolean }) {
  const { open } = usePanel();
  const { running } = useAgent();
  if (open) return null;
  return (
    // Its own width decides what there is room for. Around it the view stays free to click.
    <div data-agent-bar className={cn(
        "@container pointer-events-none z-20 mx-auto max-w-175",
        sticky ? "sticky bottom-5 mt-auto w-[calc(100%-2rem)] shrink-0" : "absolute inset-x-4 bottom-5",
      )}>
      <AskField
        placeholder={placeholder}
        className="pointer-events-auto rounded-2xl shadow-float"
        before={
          <span className="grid h-8.5 w-8 shrink-0 place-items-center">
            <AgentMark working={running !== null} />
          </span>
        }
      >
        <ScopePicker />
        <ModelChip short className="@max-xl:hidden" />
        <IconButton icon={Maximize2} size="sm" label={running ? "Show what the agent does" : "Open the agent"} keys={["Ctrl", "J"]} onClick={() => openAgent()} />
      </AskField>
    </div>
  );
}
