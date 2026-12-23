import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import type { Graph, GraphNode } from "./model";

export interface Placed extends SimulationNodeDatum, GraphNode {
  x: number;
  y: number;
}
export type Joined = SimulationLinkDatum<Placed> & { source: Placed; target: Placed; suggested: boolean };

export const radiusOf = ({ kind, links }: GraphNode) => Math.min(6 + Math.sqrt(links) * 1.9, 18) * (kind === "tag" ? 0.8 : 1);

/** Where everything was, so a filter or an edit does not shuffle what stays. */
const places = new Map<string, { x: number; y: number }>();

export interface Layout {
  nodes: Placed[];
  links: Joined[];
  simulation: Simulation<Placed, Joined>;
}

/** Gives every node a place. Nodes that are linked end up near each other. */
export function layOut({ nodes, edges }: Graph): Layout {
  let fresh = 0;
  const placed = nodes.map((node, index): Placed => {
    const known = places.get(node.id);
    if (!known) fresh += 1;
    // A sunflower spiral, the same one every time.
    const distance = 26 * Math.sqrt(index + 0.5);
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    return { ...node, ...(known ?? { x: distance * Math.cos(angle), y: distance * Math.sin(angle) }) };
  });
  const byId = new Map(placed.map((node) => [node.id, node]));
  const links = edges.flatMap(({ from, to, suggested = false }) => {
    const [source, target] = [byId.get(from), byId.get(to)];
    return source && target ? [{ source, target, suggested }] : [];
  });
  const simulation = forceSimulation<Placed, Joined>(placed)
    .force("link", forceLink<Placed, Joined>(links).distance(105).strength((link) => 0.7 / Math.max(1, Math.min(link.source.links, link.target.links))))
    .force("push", forceManyBody<Placed>().strength(-420).distanceMax(700))
    .force("apart", forceCollide<Placed>().radius((node) => radiusOf(node) + 22))
    .force("x", forceX<Placed>().strength(0.045))
    .force("y", forceY<Placed>().strength(0.06))
    .stop();
  // Most of the way before the first picture, but never so long that the page waits.
  const until = performance.now() + 220;
  simulation.alpha(fresh === 0 ? 0.05 : fresh < placed.length / 2 ? 0.4 : 1);
  while (simulation.alpha() > simulation.alphaMin() && performance.now() < until) simulation.tick();
  keep(placed);
  return { nodes: placed, links, simulation };
}

export function keep(nodes: Placed[]) {
  for (const { id, x, y } of nodes) places.set(id, { x, y });
}
