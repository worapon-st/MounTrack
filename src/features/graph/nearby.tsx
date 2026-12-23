import { useQuery } from "@tanstack/react-query";
import { Waypoints } from "lucide-react";
import { useMemo } from "react";
import type { ItemRef } from "@/api";
import { SuggestedLine } from "@/components/agent/suggestion";
import { useAgent } from "@/features/agent/agent-context";
import { linksOf } from "@/features/agent/describe";
import { Button } from "@/components/ui/button";
import { linksQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { lookAt } from "./memory";
import { buildGraph, nodeKinds, type GraphNode } from "./model";

const MOST = 9;
const everything = { kinds: new Set(nodeKinds), spaceId: null, tagId: null };

/** An item with the few it is linked to, as a small picture. The full graph is one click away. */
export function Nearby({ item }: { item: ItemRef }) {
  const { workspace, open } = useShell();
  const { data: links } = useQuery(linksQuery);
  const { waiting } = useAgent();
  const suggested = useMemo(() => waiting.all.filter(({ outOfDate }) => outOfDate === null).flatMap(linksOf), [waiting]);
  const graph = useMemo(() => links && buildGraph(workspace, links, { ...everything, suggested }, Infinity), [workspace, links, suggested]);
  const linked = graph?.near.get(item.id)?.slice(0, MOST) ?? [];
  const wished = new Set(graph?.edges.flatMap(({ from, to, suggested }) => (suggested && (from === item.id || to === item.id) ? [from === item.id ? to : from] : [])));
  const near = [...linked, ...(graph?.nodes.filter(({ id }) => wished.has(id)) ?? [])];
  const spots = near.map((node, index) => {
    const angle = -2.5 + (index / near.length) * Math.PI * 2;
    const far = index % 2 ? 1 : 0.8;
    return { node, x: 106 + Math.cos(angle) * 78 * far, y: 72 + Math.sin(angle) * 50 * far };
  });
  const between = spots.flatMap((a, i) =>
    spots.slice(i + 1).flatMap((b) => (graph?.near.get(a.node.id)?.some(({ id }) => id === b.node.id) ? [[a, b] as const] : [])),
  );
  return (
    <div className="grid gap-2">
      <svg viewBox="0 0 212 144" role="img" aria-label={near.length === 0 ? "Not linked to anything" : `Linked to ${near.map((node) => node.title).join(", ")}`} className="w-full rounded-lg bg-muted">
        <g className="stroke-muted-foreground" strokeOpacity="0.45">
          {between.map(([a, b]) => (
            <line key={`${a.node.id} ${b.node.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
          ))}
        </g>
        <g className="stroke-foreground" strokeOpacity="0.7">
          {spots.filter(({ node }) => !wished.has(node.id)).map(({ node, x, y }) => (
            <line key={node.id} x1={106} y1={72} x2={x} y2={y} />
          ))}
        </g>
        {spots.filter(({ node }) => wished.has(node.id)).map(({ node, x, y }) => (
          <SuggestedLine key={node.id} x1={106} y1={72} x2={x} y2={y} />
        ))}
        {spots.map((spot) => (
          <Mark key={spot.node.id} {...spot} />
        ))}
        <circle cx={106} cy={72} r={9} className="fill-foreground" />
      </svg>
      <Button
        className="w-full justify-center"
        onClick={() => {
          lookAt(item.id);
          open({ kind: "graph" });
        }}
      >
        <Waypoints /> Open graph
      </Button>
    </div>
  );
}

function Mark({ node, x, y }: { node: GraphNode; x: number; y: number }) {
  const title = <title>{node.title}</title>;
  if (node.kind === "tag") {
    return (
      <rect x={x - 4.5} y={y - 4.5} width={9} height={9} rx={2} className="fill-muted-foreground">
        {title}
      </rect>
    );
  }
  return (
    <circle cx={x} cy={y} r={5.5} strokeWidth={2} className={node.kind === "doc" ? "fill-foreground stroke-foreground" : "fill-muted stroke-foreground"}>
      {title}
    </circle>
  );
}
