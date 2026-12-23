import { radiusOf, type Layout, type Placed } from "./layout";

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Colours {
  foreground: string;
  muted: string;
  background: string;
  agent: string;
  font: string;
}

/** The canvas uses the same tokens as everything else. */
export function readColours(element: HTMLElement): Colours {
  const style = getComputedStyle(element);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
    foreground: token("--foreground"),
    muted: token("--muted-foreground"),
    background: token("--background"),
    agent: token("--agent"),
    font: style.fontFamily,
  };
}

type Scene = {
  layout: Layout;
  camera: Camera;
  colours: Colours;
  /** The one that is selected or under the pointer, and what it is linked to. */
  focus: string | null;
  near: ReadonlySet<string>;
  selected: string | null;
  names: boolean;
  width: number;
  height: number;
};

type Box = { left: number; right: number; top: number; bottom: number };

const DIMMED = 0.32;

export function draw(context: CanvasRenderingContext2D, scene: Scene) {
  const { layout, camera, colours, focus, near, selected, names, width, height } = scene;
  const scale = window.devicePixelRatio;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, height);
  context.translate(width / 2 + camera.x, height / 2 + camera.y);
  context.scale(camera.zoom, camera.zoom);
  const lit = (id: string) => focus === null || id === focus || near.has(id);

  for (const bright of [false, true]) {
    context.beginPath();
    for (const { source, target, suggested } of layout.links) {
      if (suggested) continue;
      if ((source.id === focus || target.id === focus) !== bright) continue;
      context.moveTo(source.x, source.y);
      context.lineTo(target.x, target.y);
    }
    context.strokeStyle = bright ? colours.foreground : colours.muted;
    context.globalAlpha = bright ? 0.85 : focus === null ? 0.45 : 0.22;
    context.lineWidth = (bright ? 1.6 : 1) / Math.sqrt(camera.zoom);
    context.stroke();
  }

  // A link that the agent suggests is blue and dashed, like all it suggests.
  context.beginPath();
  for (const { source, target, suggested } of layout.links) {
    if (!suggested) continue;
    context.moveTo(source.x, source.y);
    context.lineTo(target.x, target.y);
  }
  context.globalAlpha = 1;
  context.strokeStyle = colours.agent;
  context.lineWidth = 2 / Math.sqrt(camera.zoom);
  context.setLineDash([6, 4]);
  context.stroke();
  context.setLineDash([]);

  const bounds = inView(camera, width, height);
  const shown = layout.nodes.filter(({ x, y }) => x > bounds.left && x < bounds.right && y > bounds.top && y < bounds.bottom);
  for (const node of shown) {
    context.globalAlpha = lit(node.id) ? 1 : DIMMED;
    drawNode(context, node, colours, node.id === selected);
  }
  if (!names) return;
  context.textAlign = "center";
  context.textBaseline = "top";
  const size = 12.5 / camera.zoom;
  const taken: Box[] = [];
  // The names that matter most get their place first. One that would cover another is left out.
  const order = shown.toSorted((a, b) => Number(b.id === focus) - Number(a.id === focus) || Number(near.has(b.id)) - Number(near.has(a.id)) || b.links - a.links);
  for (const node of order) {
    const bright = lit(node.id);
    context.font = `${node.id === focus ? 600 : 450} ${size}px ${colours.font}`;
    const text = node.title.length > 34 ? `${[...node.title].slice(0, 32).join("").trimEnd()}…` : node.title;
    const half = context.measureText(text).width / 2;
    const top = node.y + radiusOf(node) + 6 / camera.zoom;
    const box = { left: node.x - half, right: node.x + half, top, bottom: top + size * 1.3 };
    if (taken.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) continue;
    taken.push(box);
    context.globalAlpha = bright ? 1 : DIMMED;
    context.fillStyle = focus !== null && bright ? colours.foreground : colours.muted;
    // The line behind a name is cut, so it can be read.
    context.strokeStyle = colours.background;
    context.lineWidth = 3 / camera.zoom;
    context.lineJoin = "round";
    context.strokeText(text, node.x, top);
    context.fillText(text, node.x, top);
  }
  context.globalAlpha = 1;
}

/** Docs are dots, tasks are rings and tags are small squares. */
function drawNode(context: CanvasRenderingContext2D, node: Placed, colours: Colours, selected: boolean) {
  const radius = radiusOf(node);
  context.beginPath();
  if (node.kind === "tag") context.roundRect(node.x - radius, node.y - radius, radius * 2, radius * 2, 3);
  else context.arc(node.x, node.y, radius, 0, Math.PI * 2);
  context.fillStyle = node.kind === "task" ? colours.background : node.kind === "tag" ? colours.muted : colours.foreground;
  context.fill();
  if (node.kind === "task") {
    context.strokeStyle = colours.foreground;
    context.lineWidth = 2.25;
    context.stroke();
  }
  if (!selected) return;
  context.beginPath();
  context.arc(node.x, node.y, radius + 5, 0, Math.PI * 2);
  context.strokeStyle = colours.foreground;
  context.lineWidth = 2;
  context.stroke();
}

function inView({ x, y, zoom }: Camera, width: number, height: number) {
  const margin = 140;
  return {
    left: (-width / 2 - x - margin) / zoom,
    right: (width / 2 - x + margin) / zoom,
    top: (-height / 2 - y - margin) / zoom,
    bottom: (height / 2 - y + margin) / zoom,
  };
}

/** The camera that shows everything. */
export function fit(nodes: Placed[], width: number, height: number): Camera {
  if (nodes.length === 0) return { x: 0, y: 0, zoom: 1 };
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const zoom = Math.min(1.15, Math.max(0.12, Math.min((width - 160) / (right - left + 1), (height - 130) / (bottom - top + 1))));
  return { x: (-(left + right) / 2) * zoom, y: (-(top + bottom) / 2) * zoom, zoom };
}
