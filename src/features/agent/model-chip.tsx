import { useQuery } from "@tanstack/react-query";
import { Cloud, Laptop } from "lucide-react";
import type { AiPlace } from "@/api";
import { Tooltip } from "@/components/ui/tooltip";
import { serverQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { cn } from "@/lib/cn";

export const placeIcon = { local: Laptop, cloud: Cloud };
export const placeName: Record<AiPlace, string> = { local: "Local", cloud: "Cloud" };

/** Goes to the part of Settings about the agent. */
export function useAgentSettings() {
  const { open } = useShell();
  return () => {
    open({ kind: "settings" });
    setTimeout(() => document.getElementById("agent-settings")?.scrollIntoView({ block: "start" }), 50);
  };
}

export function useModel() {
  const { ai } = useShell().settings;
  const model = ai[ai.place];
  const { data: server } = useQuery(serverQuery(ai.place, model));
  return { place: ai.place, name: model.model.trim(), host: server?.host ?? "" };
}

/** Which model answers and where it runs. A click goes to Settings. */
export function ModelChip({ short = false, className }: { short?: boolean; className?: string }) {
  const { place, name, host } = useModel();
  const settings = useAgentSettings();
  const Icon = placeIcon[place];
  const where = place === "local" ? "Nothing leaves this computer." : `What it reads is sent to ${host || "the server"}.`;
  return (
    <Tooltip label={name ? `${name}. ${where}` : "The agent needs a model"}>
      <button
        type="button"
        onClick={settings}
        aria-label={name ? `${placeName[place]} model: ${name}` : "Choose a model"}
        className={cn("press inline-flex h-7 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-meta text-muted-foreground hover:bg-accent hover:text-foreground", className)}
      >
        <Icon aria-hidden className="size-4 shrink-0 stroke-[1.75]" />
        <span className="truncate">{!name ? "Choose a model" : short ? placeName[place] : name}</span>
      </button>
    </Tooltip>
  );
}

/** Always there while a cloud model is on, because what it reads leaves this computer. */
export function CloudNotice({ className }: { className?: string }) {
  const { place, host } = useModel();
  if (place === "local") return null;
  return (
    <p className={cn("flex items-start gap-2 text-meta text-muted-foreground", className)}>
      <Cloud aria-hidden className="mt-0.5 size-3.5 shrink-0 stroke-[1.75]" />
      <span className="min-w-0 wrap-anywhere">Cloud model: your requests and what it reads are sent to {host || "its server"}.</span>
    </p>
  );
}
