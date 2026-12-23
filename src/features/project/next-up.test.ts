import { expect, test } from "vitest";
import { scenarioNamed } from "@/api/fake/scenarios";
import { buildWorkspace } from "@/features/data/workspace";
import { nextUp } from "./next-up";

test("the late task comes first, and a closed one never does", () => {
  const { structure, tasks } = scenarioNamed("demo").start;
  const workspace = buildWorkspace(structure, tasks);
  const list = structure.lists.find((list) => list.name === "ProjTracker");
  const scope = { kind: "list", id: list?.id ?? "" } as const;
  expect(nextUp(workspace, scope)?.title).toBe("Choose the doc editor");
  expect(nextUp(workspace, { kind: "list", id: "missing" })).toBeUndefined();
});
