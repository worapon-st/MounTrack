import { describe, expect, it } from "vitest";
import type { Placed } from "./layout";
import { nextNode } from "./view";

const at = (id: string, x: number, y: number): Placed => ({ id, kind: "doc", title: id, links: 0, x, y });
/** `far` is straight ahead to the right, `near` is closer but far to the side. */
const nodes = [at("middle", 0, 0), at("far", 100, 0), at("near", 40, 80), at("up", 5, -50), at("left", -30, 10)];
type Direction = [number, number];
const [right, left, up, down]: [Direction, Direction, Direction, Direction] = [[1, 0], [-1, 0], [0, -1], [0, 1]];

describe("walking through the graph with the arrow keys", () => {
  it("goes to the nearest one in that direction, and prefers straight ahead", () => {
    expect(nextNode(nodes, "middle", right)?.id).toBe("far");
    expect(nextNode(nodes, "middle", left)?.id).toBe("left");
    expect(nextNode(nodes, "middle", up)?.id).toBe("up");
    expect(nextNode(nodes, "middle", down)?.id).toBe("near");
  });

  it("stays when nothing lies there, and starts somewhere when nothing is selected", () => {
    expect(nextNode(nodes, "far", right)).toBeUndefined();
    expect(nextNode(nodes, null, right)?.id).toBe("middle");
    expect(nextNode(nodes, "gone", right)?.id).toBe("middle");
    expect(nextNode([], null, right)).toBeUndefined();
  });
});
