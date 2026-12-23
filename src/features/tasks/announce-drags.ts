import type { DndContextProps } from "@dnd-kit/core";

/** What a screen reader hears while a task is dragged, and how to move one with the keys. */
export function announceDrags(
  tasks: ReadonlyMap<string, { title: string }>,
  withKeys: string,
): NonNullable<DndContextProps["accessibility"]> {
  const title = (id: string | number) => tasks.get(String(id))?.title ?? "The task";
  return {
    screenReaderInstructions: { draggable: withKeys },
    announcements: {
      onDragStart: ({ active }) => `Picked up ${title(active.id)}.`,
      onDragOver: () => undefined,
      onDragEnd: ({ active }) => `Dropped ${title(active.id)}.`,
      onDragCancel: ({ active }) => `${title(active.id)} went back to its place.`,
    },
  };
}
