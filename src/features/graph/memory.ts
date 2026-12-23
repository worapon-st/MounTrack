import { nodeKinds, type NodeKind } from "./model";

/** What the graph showed last, for as long as the app is open. */
export const memory: { kinds: readonly NodeKind[]; names: boolean; spaceId: string | null; tagId: string | null; selected: string | null } = {
  kinds: nodeKinds,
  names: true,
  spaceId: null,
  tagId: null,
  selected: null,
};

/** Shows one item with everything around it the next time the graph opens. */
export function lookAt(id: string) {
  Object.assign(memory, { kinds: nodeKinds, spaceId: null, tagId: null, selected: id });
}
