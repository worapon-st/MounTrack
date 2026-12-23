import { Maximize, ZoomIn, ZoomOut } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useEffectEvent, useRef } from "react";
import { IconButton } from "@/components/ui/icon-button";
import type { Graph } from "./model";
import { GraphView, type ViewOptions } from "./view";

type GraphCanvasProps = Omit<ViewOptions, "still"> & { graph: Graph };

/** The graph itself. Drag to move, scroll to zoom, arrows to walk from one to the next. */
export function GraphCanvas({ graph, ...options }: GraphCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<GraphView | null>(null);
  const still = useReducedMotion() ?? false;

  const make = useEffectEvent((element: HTMLCanvasElement) => new GraphView(element, graph, { ...options, still }));
  useEffect(() => {
    if (!canvas.current) return;
    const made = make(canvas.current);
    view.current = made;
    return () => made.destroy();
  }, []);
  useEffect(() => view.current?.setGraph(graph), [graph]);
  useEffect(() => view.current?.setOptions({ ...options, still }));

  return (
    <>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={`${graph.nodes.length} items and ${graph.edges.length} links. Arrow keys walk through them, Enter opens one.`}
        className="absolute inset-0 size-full touch-none rounded-xl -outline-offset-2 active:cursor-grabbing"
      />
      <div className="absolute bottom-5 left-5 grid gap-1.5">
        <IconButton icon={ZoomIn} variant="outline" label="Zoom in" keys={["+"]} onClick={() => view.current?.zoomBy(1.25)} />
        <IconButton icon={ZoomOut} variant="outline" label="Zoom out" keys={["-"]} onClick={() => view.current?.zoomBy(0.8)} />
        <IconButton icon={Maximize} variant="outline" label="Show everything" onClick={() => view.current?.showAll()} />
      </div>
    </>
  );
}
