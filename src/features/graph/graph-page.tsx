import { useQuery } from "@tanstack/react-query";
import { Tag, Waypoints } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import type { Suggestion } from "@/api";
import { AgentBar } from "@/features/agent/agent-bar";
import { useAgent } from "@/features/agent/agent-context";
import { linksOf } from "@/features/agent/describe";
import { SuggestionGroups } from "@/features/agent/suggestion-group";
import { Button } from "@/components/ui/button";
import { OptionList } from "@/components/ui/option-list";
import { Popover } from "@/components/ui/popover";
import { EmptyState, ErrorState } from "@/components/ui/state";
import { linksQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { cn } from "@/lib/cn";
import { GraphCanvas } from "./canvas";
import { KindMark } from "./kind-mark";
import { buildGraph, nodeKinds, type GraphNode, type NodeKind } from "./model";
import { memory } from "./memory";

const kindLabels: Record<NodeKind, string> = { doc: "Docs", task: "Tasks", tag: "Tags" };

/** How docs, tasks and tags hang together. */
export function GraphPage() {
  const { workspace, open } = useShell();
  const { data: links, error, refetch } = useQuery(linksQuery);
  const [kinds, setKinds] = useState(memory.kinds);
  const [names, setNames] = useState(memory.names);
  const [spaceId, setSpace] = useState(memory.spaceId);
  const [tagId, setTag] = useState(memory.tagId);
  const [selected, setSelected] = useState(memory.selected);
  const place = spaceId !== null && workspace.space.has(spaceId) ? spaceId : null;
  const tag = tagId !== null && workspace.tag.has(tagId) ? tagId : null;
  Object.assign(memory, { kinds, names, spaceId, tagId, selected });

  const { waiting } = useAgent();
  const suggested = useMemo(() => waiting.all.filter(({ outOfDate }) => outOfDate === null).flatMap(linksOf), [waiting]);
  const graph = useMemo(
    () => (links ? buildGraph(workspace, links, { kinds: new Set(kinds), spaceId: place, tagId: tag, suggested }) : null),
    [workspace, links, suggested, kinds, place, tag],
  );
  const chosen = graph?.nodes.find((node) => node.id === selected);
  /** What the agent would link to the selected item. */
  const wished = waiting.all.filter((suggestion) =>
    linksOf(suggestion).some(
      ({ from, to }) =>
        (from.id === chosen?.id || to.id === chosen?.id) &&
        graph?.edges.some((edge) => edge.suggested && [edge.from, edge.to].includes(from.id) && [edge.from, edge.to].includes(to.id)),
    ),
  );
  const openNode = (id: string) => {
    const node = graph?.nodes.find((other) => other.id === id);
    if (node) open({ kind: node.kind, id });
  };
  const { spaces, tags, docs } = workspace.structure;

  return (
    <main className="relative min-w-0 flex-1 overflow-hidden rounded-xl border bg-background">
      {graph && graph.nodes.length > 0 && (
        <GraphCanvas graph={graph} names={names} selected={chosen?.id ?? null} onSelect={setSelected} onOpen={openNode} />
      )}
      <header className="pointer-events-none relative flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-6 pt-5 *:pointer-events-auto">
        <h1 className="text-page">Graph</h1>
        <div className="flex flex-wrap items-center gap-0.5">
          {nodeKinds.map((kind) => (
            <Toggle
              key={kind}
              on={kinds.includes(kind)}
              onToggle={() => setKinds(kinds.includes(kind) ? kinds.filter((other) => other !== kind) : [...kinds, kind])}
            >
              <KindMark kind={kind} /> {kindLabels[kind]}
            </Toggle>
          ))}
          <Toggle on={names} onToggle={() => setNames(!names)}>
            <Tag aria-hidden className="size-4 stroke-[1.75]" /> Names
          </Toggle>
          {spaces.length > 1 && (
            <Choice label="Space" all="All spaces" options={spaces} value={place} onPick={setSpace} />
          )}
          {tags.length > 0 && <Choice label="Tag" all="Any tag" options={tags} value={tag} onPick={setTag} />}
        </div>
      </header>
      {error && (
        <div className="relative px-6 pt-6">
          <ErrorState title="The links did not load" message={error.message} onRetry={() => void refetch()} />
        </div>
      )}
      {graph?.nodes.length === 0 && (
        <div className="relative px-6 pt-6">
          <EmptyState icon={Waypoints} title={docs.length === 0 && tags.length === 0 ? "Nothing to connect yet" : "Nothing fits these filters"}>
            {docs.length === 0 && tags.length === 0
              ? "Docs, tasks and tags show here as soon as they are linked. Type [[ in a doc or a description to make a link."
              : "Turn a kind back on, or choose another space or tag."}
          </EmptyState>
        </div>
      )}
      {graph && graph.hidden > 0 && (
        <p className="absolute bottom-6 left-18 text-meta text-muted-foreground">
          The {graph.nodes.length.toLocaleString()} most linked items are shown, and {graph.hidden.toLocaleString()} are not.
        </p>
      )}
      <AgentBar placeholder="Find notes with no links, or suggest new ones" />
      {graph && chosen && <Card node={chosen} near={graph.near.get(chosen.id) ?? []} wished={wished} onSelect={setSelected} onOpen={() => openNode(chosen.id)} />}
    </main>
  );
}

function Toggle({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={cn("press flex h-8.5 items-center gap-2 rounded-md px-2.5 hover:bg-accent", !on && "text-muted-foreground line-through opacity-70")}
    >
      {children}
    </button>
  );
}

type ChoiceProps = {
  label: string;
  /** What it says when nothing is chosen. */
  all: string;
  options: { id: string; name: string }[];
  value: string | null;
  onPick: (id: string | null) => void;
};

function Choice({ label, all, options, value, onPick }: ChoiceProps) {
  const name = options.find((option) => option.id === value)?.name;
  return (
    <Popover
      label={label}
      align="end"
      trigger={
        <Button variant="ghost" aria-label={`${label}: ${name ?? all}`} className={cn("max-w-44", !name && "text-muted-foreground")}>
          <span className="truncate">{name ?? all}</span>
        </Button>
      }
    >
      {(close) => (
        <OptionList
          label={label}
          placeholder={`Find a ${label.toLowerCase()}`}
          options={[{ value: "", label: all }, ...options.map((option) => ({ value: option.id, label: option.name }))]}
          selected={[value ?? ""]}
          onSelect={(id) => {
            onPick(id || null);
            close();
          }}
        />
      )}
    </Popover>
  );
}

type CardProps = { node: GraphNode; near: GraphNode[]; wished: Suggestion[]; onSelect: (id: string) => void; onOpen: () => void };

/** What is selected, and everything it is linked to. */
function Card({ node, near, wished, onSelect, onOpen }: CardProps) {
  return (
    <section
      aria-label={node.title}
      className="absolute top-16 right-5 flex max-h-[calc(100%-10rem)] w-67 animate-fade flex-col rounded-lg border bg-popover shadow-float"
    >
      <div className="px-4 pt-3.5 pb-1.5">
        <h2 className="text-section wrap-anywhere">{node.title}</h2>
        <p className="text-muted-foreground">
          {near.length === 0 ? "Not linked to anything" : `Linked to ${near.length} ${near.length === 1 ? "item" : "items"}`}
        </p>
      </div>
      <ul className="scroll-quiet min-h-0 overflow-y-auto px-2">
        {near.map(({ id, kind, title }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onSelect(id)}
              className="flex min-h-7.5 w-full items-center gap-2.5 rounded-md px-2 py-1 text-left -outline-offset-2 hover:bg-foreground/5"
            >
              <KindMark kind={kind} />
              <span className="min-w-0 truncate">{title}</span>
            </button>
          </li>
        ))}
      </ul>
      {wished.length > 0 && (
        <div className="scroll-quiet min-h-24 overflow-y-auto px-3 pt-2.5">
          <SuggestionGroups boxed suggestions={wished} />
        </div>
      )}
      <div className="p-4 pt-2.5">
        <Button className="w-full justify-center" onClick={onOpen}>
          Open
        </Button>
      </div>
    </section>
  );
}
