import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Group } from "@/features/views/arrange";
import { staysPut, targetAt, type DropTarget } from "./drop-target";

interface Drag {
  /** The card that is held. */
  id: string;
  /** All cards that move with it. */
  ids: string[];
}

type CardDragOptions = {
  groups: Group[];
  sorted: boolean;
  /** The cards that go along with this one. */
  together: (id: string) => string[];
  onDrop: (ids: string[], group: Group, after: string | null) => void;
};

/** Follows a dragged card and says where it would land. A place that changes nothing is no target. */
export function useCardDrag({ groups, sorted, together, onDrop }: CardDragOptions) {
  const board = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const groupOf = (id: string) => groups.find((group) => group.id === id);

  function find(ids: string[]): DropTarget | null {
    if (!board.current) return null;
    const found = targetAt(board.current, pointer.current, (id) => groupOf(id)?.tasks ?? [], new Set(ids));
    const same = found && staysPut(groupOf(found.group)?.tasks ?? [], ids, found.after, sorted);
    return same ? null : found;
  }

  const aim = useEffectEvent(() => {
    if (!drag) return;
    const next = find(drag.ids);
    setTarget((now) => (now?.group === next?.group && now?.after === next?.after && now?.y === next?.y ? now : next));
  });

  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const move = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
      aim();
    };
    // The cards also move under a still pointer, while a column scrolls by itself.
    const scroll = () => aim();
    // A key such as Escape or Delete must not reach the view while a card is in the air.
    const key = (event: KeyboardEvent) => event.preventDefault();
    window.addEventListener("pointermove", move);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [dragging]);

  const stop = () => {
    setDrag(null);
    setTarget(null);
  };

  return {
    board,
    drag,
    target,
    start: (id: string, event: Event | null) => {
      if (event instanceof PointerEvent) pointer.current = { x: event.clientX, y: event.clientY };
      setDrag({ id, ids: together(id) });
    },
    drop: () => {
      const found = drag && find(drag.ids);
      const group = found && groupOf(found.group);
      stop();
      if (group) onDrop(drag.ids, group, found.after);
    },
    stop,
  };
}
