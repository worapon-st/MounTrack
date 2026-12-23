import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Task } from "@/api";
import { useWorkspace } from "@/features/shell/shell-context";
import { TaskMenuArea } from "@/features/tasks/task-menu-area";
import type { TasksProps } from "@/features/tasks/view-props";
import type { Group } from "@/features/views/arrange";
import { propertiesOf } from "@/features/views/properties";
import { useView } from "@/features/views/use-view";
import { useToday } from "@/lib/use-today";
import { useWidth } from "@/lib/use-width";
import { fitting, widthOf } from "./columns";
import { GroupHeader } from "./group-header";
import { ListHeader } from "./list-header";
import { NewRow } from "./new-row";
import { TaskRow } from "./task-row";
import { useRenaming } from "./use-renaming";

type ListViewProps = TasksProps & { folded: ReadonlySet<string>; onFold: (group: string) => void };

type Line = { kind: "group"; group: Group } | { kind: "task"; task: Task } | { kind: "new"; group: Group };
const heights = { group: 44, task: 46, new: 46 };
const HEADER = 36;
/** Room to scroll the last rows free of the bar for selected tasks. */
const BAR = 88;

/** The tasks as rows, in sections that fold. Only the rows in sight are drawn. */
export function ListView({ scope, groups, config, view, folded, onFold }: ListViewProps) {
  const workspace = useWorkspace();
  const { change } = useView(scope, "list");
  const today = useToday();
  const scroller = useRef<HTMLDivElement>(null);
  const width = useWidth(scroller);
  const renaming = useRenaming(view);
  const [adding, setAdding] = useState<string | null>(null);

  const properties = useMemo(() => propertiesOf(workspace, scope), [workspace, scope]);
  const chosen = useMemo(
    () => config.show.flatMap((by) => properties.find((property) => property.by === by && by !== config.group) ?? []),
    [config, properties],
  );
  const columns = useMemo(() => fitting(chosen, width), [chosen, width]);
  const template = ["1.75rem", "2rem", "minmax(0, 1fr)", ...columns.map((property) => `${widthOf(property) / 16}rem`)].join(" ");

  const lines = useMemo(
    () =>
      groups.flatMap((group): Line[] => [
        ...(group.by ? [{ kind: "group", group } as const] : []),
        ...(folded.has(group.id) ? [] : group.tasks.map((task) => ({ kind: "task", task }) as const)),
        ...(adding === group.id || !group.by ? [{ kind: "new", group } as const] : []),
      ]),
    [groups, folded, adding],
  );
  // eslint-disable-next-line react-hooks/incompatible-library -- nothing here is memoised by hand on what it returns.
  const virtual = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scroller.current,
    estimateSize: (index) => heights[lines[index]?.kind ?? "task"],
    getItemKey: (index) => {
      const line = lines[index];
      return line?.kind === "task" ? line.task.id : `${line?.kind} ${line?.group.id}`;
    },
    overscan: 8,
    // The names of the columns stay on top of the rows.
    scrollMargin: HEADER,
    scrollPaddingStart: HEADER,
    scrollPaddingEnd: view.selected.size > 0 ? BAR : 12,
    paddingEnd: BAR,
  });
  useEffect(() => virtual.measure(), [lines, virtual]);

  const currentLine = lines.findIndex((line) => line.kind === "task" && line.task.id === view.current);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (seen.current === view.current) return;
    seen.current = view.current;
    if (currentLine >= 0) virtual.scrollToIndex(currentLine);
  }, [view, currentLine, virtual]);

  return (
    <div role="grid" aria-label="Tasks" aria-rowcount={lines.length + 1} aria-multiselectable className="flex min-h-0 flex-1 flex-col px-4">
      <div ref={scroller} role="presentation" className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        <ListHeader
          title={properties.find((property) => property.by === "title")}
          columns={columns}
          hidden={chosen.slice(columns.length)}
          template={template}
          sort={config.sort}
          onSort={(sort) => change({ sort })}
        />
        <TaskMenuArea view={view} onRename={renaming.start}>
          <div role="rowgroup" className="relative" style={{ height: virtual.getTotalSize() }}>
            {virtual.getVirtualItems().map(({ key, index, start }) => {
              const line = lines[index];
              return (
                line && (
                  <div key={key} role="presentation" className="absolute inset-x-0 top-0" style={{ transform: `translateY(${start - HEADER}px)` }}>
                    {line.kind === "task" && (
                      <TaskRow
                        task={line.task}
                        workspace={workspace}
                        view={view}
                        columns={columns}
                        template={template}
                        today={today}
                        rowIndex={index + 2}
                        onRename={renaming.onRename(line.task.id)}
                      />
                    )}
                    {line.kind === "group" && (
                      <GroupHeader
                        group={line.group}
                        workspace={workspace}
                        rowIndex={index + 2}
                        open={!folded.has(line.group.id)}
                        onFold={() => onFold(line.group.id)}
                        onAdd={() => {
                          if (folded.has(line.group.id)) onFold(line.group.id);
                          setAdding(line.group.id);
                        }}
                      />
                    )}
                    {line.kind === "new" && (
                      <NewRow
                        scope={scope}
                        group={line.group}
                        open={adding === line.group.id}
                        onOpen={() => setAdding(line.group.id)}
                        onClose={() => setAdding(null)}
                      />
                    )}
                  </div>
                )
              );
            })}
          </div>
        </TaskMenuArea>
      </div>
    </div>
  );
}
