import { useState, type ReactNode } from "react";
import { ContextMenu } from "@/components/ui/menu";
import { useShell } from "@/features/shell/shell-context";
import { taskMenu } from "./task-menu";
import type { TaskView } from "./use-task-view";

type TaskMenuAreaProps = { view: TaskView; onRename: (id: string) => void; children: ReactNode; className?: string };

/** The right click menu for the rows inside. They share one, because there can be thousands. */
export function TaskMenuArea({ view, onRename, children, className }: TaskMenuAreaProps) {
  const shell = useShell();
  const [id, setId] = useState<string | null>(null);
  const items = id
    ? taskMenu(shell, {
        ids: view.together(id),
        openPanel: () => view.openPanel(id),
        openTab: () => view.openTab(id),
        rename: () => onRename(id),
      })
    : [];
  return (
    <ContextMenu items={items}>
      <div
        role="presentation"
        className={className}
        onContextMenuCapture={(event) => {
          const row = event.target instanceof Element && event.target.closest<HTMLElement>("[data-task]");
          if (row && row.dataset.task) setId(row.dataset.task);
          else event.stopPropagation();
        }}
      >
        {children}
      </div>
    </ContextMenu>
  );
}
