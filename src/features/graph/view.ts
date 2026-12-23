import { draw, fit, readColours, type Camera, type Colours } from "./draw";
import { keep, layOut, radiusOf, type Layout, type Placed } from "./layout";
import type { Graph } from "./model";

export interface ViewOptions {
  names: boolean;
  selected: string | null;
  /** Nothing moves by itself. */
  still: boolean;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
}

const clampZoom = (zoom: number) => Math.min(3, Math.max(0.1, zoom));
const directions: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

/** The picture on the canvas, and what the mouse and the keys do to it. */
export class GraphView {
  private readonly canvas: HTMLCanvasElement;
  private readonly watcher: ResizeObserver;
  private readonly theme: MutationObserver;
  private readonly listening = new AbortController();
  private graph: Graph;
  private layout: Layout;
  private options: ViewOptions;
  private camera: Camera | null = null;
  private colours: Colours | null = null;
  private hover: string | null = null;
  private held: { x: number; y: number; moved: boolean; node: Placed | null } | null = null;
  private frame = 0;
  /** I moved or zoomed it. Until then it always shows everything. */
  private steered = false;

  constructor(canvas: HTMLCanvasElement, graph: Graph, options: ViewOptions) {
    this.canvas = canvas;
    this.graph = graph;
    this.options = options;
    this.layout = layOut(graph);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(canvas);
    this.theme = new MutationObserver(() => {
      this.colours = null;
      this.request();
    });
    this.theme.observe(document.documentElement, { attributeFilter: ["class"] });
    void document.fonts.ready.then(() => this.request());

    const { signal } = this.listening;
    canvas.addEventListener("wheel", (event) => this.wheel(event), { passive: false, signal });
    canvas.addEventListener("pointerdown", (event) => this.press(event), { signal });
    canvas.addEventListener("pointermove", (event) => this.drag(event), { signal });
    canvas.addEventListener("pointerup", () => this.release(), { signal });
    canvas.addEventListener("pointercancel", () => this.release(), { signal });
    canvas.addEventListener("dblclick", () => this.options.selected && this.options.onOpen(this.options.selected), { signal });
    canvas.addEventListener("keydown", (event) => this.key(event), { signal });
  }

  destroy() {
    this.watcher.disconnect();
    this.theme.disconnect();
    this.listening.abort();
    this.layout.simulation.stop();
    cancelAnimationFrame(this.frame);
  }

  setGraph(graph: Graph) {
    if (graph === this.graph) return;
    this.graph = graph;
    this.layout = layOut(graph);
    this.request();
  }

  setOptions(options: ViewOptions) {
    this.options = options;
    this.request();
  }

  zoomBy(by: number) {
    this.zoomAt(by, this.canvas.clientWidth / 2, this.canvas.clientHeight / 2);
  }

  showAll() {
    this.steered = false;
    this.request();
  }

  private request() {
    this.frame ||= requestAnimationFrame(() => this.paint());
  }

  private paint() {
    this.frame = 0;
    const { canvas, layout, options } = this;
    const { simulation } = layout;
    const context = canvas.getContext("2d");
    if (!context || canvas.width === 0) return;
    const moving = () => simulation.alpha() > simulation.alphaMin();
    if (moving()) simulation.tick();
    while (options.still && moving()) simulation.tick();

    if (!this.steered) this.camera = fit(layout.nodes, canvas.clientWidth, canvas.clientHeight);
    if (!this.camera) return;
    this.colours ??= readColours(canvas);
    const focus = options.selected ?? this.hover;
    draw(context, {
      layout,
      camera: this.camera,
      colours: this.colours,
      focus,
      near: new Set(this.graph.near.get(focus ?? "")?.map((node) => node.id)),
      selected: options.selected,
      names: options.names,
      width: canvas.clientWidth,
      height: canvas.clientHeight,
    });
    if (moving()) this.request();
    else keep(layout.nodes);
  }

  private resize() {
    const { canvas } = this;
    canvas.width = canvas.clientWidth * window.devicePixelRatio;
    canvas.height = canvas.clientHeight * window.devicePixelRatio;
    this.request();
  }

  /** What is at this place on the canvas stays there. */
  private zoomAt(by: number, x: number, y: number) {
    const now = this.camera;
    if (!now) return;
    this.steered = true;
    const zoom = clampZoom(now.zoom * by);
    const change = zoom / now.zoom;
    const [cx, cy] = [x - this.canvas.clientWidth / 2, y - this.canvas.clientHeight / 2];
    this.camera = { zoom, x: cx - (cx - now.x) * change, y: cy - (cy - now.y) * change };
    this.request();
  }

  private wheel(event: WheelEvent) {
    event.preventDefault();
    this.zoomAt(Math.exp(-event.deltaY * 0.0014), event.offsetX, event.offsetY);
  }

  private toWorld(event: PointerEvent) {
    const { x, y, zoom } = this.camera ?? { x: 0, y: 0, zoom: 1 };
    return {
      x: (event.offsetX - this.canvas.clientWidth / 2 - x) / zoom,
      y: (event.offsetY - this.canvas.clientHeight / 2 - y) / zoom,
    };
  }

  private nodeAt(event: PointerEvent): Placed | null {
    const { x, y } = this.toWorld(event);
    const slack = 6 / (this.camera?.zoom ?? 1);
    let found: Placed | null = null;
    let nearest = Infinity;
    for (const node of this.layout.nodes) {
      const distance = Math.hypot(node.x - x, node.y - y);
      if (distance < radiusOf(node) + slack && distance < nearest) [found, nearest] = [node, distance];
    }
    return found;
  }

  private press(event: PointerEvent) {
    if (event.button !== 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.held = { x: event.clientX, y: event.clientY, moved: false, node: this.nodeAt(event) };
  }

  private drag(event: PointerEvent) {
    const { held } = this;
    if (!held) {
      const over = this.nodeAt(event)?.id ?? null;
      if (over === this.hover) return;
      this.hover = over;
      this.canvas.style.cursor = over ? "pointer" : "";
      this.request();
      return;
    }
    if (!held.moved && Math.hypot(event.clientX - held.x, event.clientY - held.y) < 4) return;
    held.moved = true;
    this.steered = true;
    if (held.node) {
      const { x, y } = this.toWorld(event);
      Object.assign(held.node, { x, y, fx: x, fy: y });
      const { simulation } = this.layout;
      simulation.alpha(Math.max(simulation.alpha(), 0.25));
    } else if (this.camera) {
      this.camera = { ...this.camera, x: this.camera.x + event.movementX, y: this.camera.y + event.movementY };
    }
    this.request();
  }

  private release() {
    const { held } = this;
    this.held = null;
    if (!held) return;
    if (held.node) Object.assign(held.node, { fx: null, fy: null });
    if (!held.moved) this.options.onSelect(held.node?.id ?? null);
  }

  private key(event: KeyboardEvent) {
    const { selected, onSelect, onOpen } = this.options;
    const direction = directions[event.key];
    if (direction) {
      const next = nextNode(this.layout.nodes, selected, direction);
      if (next) {
        this.bringIntoView(next);
        onSelect(next.id);
      }
    } else if (event.key === "Enter" && selected) onOpen(selected);
    else if (event.key === "Escape" && selected) onSelect(null);
    else if (event.key === "+" || event.key === "=") this.zoomBy(1.25);
    else if (event.key === "-") this.zoomBy(0.8);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  private bringIntoView({ x, y }: Placed) {
    const now = this.camera;
    if (!now) return;
    const beyond = (value: number, limit: number) => (Math.abs(value) > limit ? value - Math.sign(value) * limit : 0);
    this.steered = true;
    this.camera = {
      ...now,
      x: now.x - beyond(x * now.zoom + now.x, this.canvas.clientWidth / 2 - 90),
      y: now.y - beyond(y * now.zoom + now.y, this.canvas.clientHeight / 2 - 70),
    };
  }
}

/** The nearest one in a direction. What lies straight ahead counts as nearer than what lies aside. */
export function nextNode(nodes: Placed[], from: string | null, [dx, dy]: [number, number]): Placed | undefined {
  const start = nodes.find((node) => node.id === from);
  if (!start) return nodes[0];
  let next: Placed | undefined;
  let least = Infinity;
  for (const node of nodes) {
    const [x, y] = [node.x - start.x, node.y - start.y];
    const ahead = x * dx + y * dy;
    const aside = Math.abs(x * dy) + Math.abs(y * dx);
    if (ahead <= 0 || aside > ahead * 2.5) continue;
    const far = ahead + aside * 1.8;
    if (far < least) [next, least] = [node, far];
  }
  return next;
}
