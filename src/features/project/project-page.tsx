import { Ellipsis, Plus, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { AgentBar } from "@/features/agent/agent-bar";
import { useAgent } from "@/features/agent/agent-context";
import { ViewSuggestions } from "@/features/agent/view-suggestions";
import { movesIn, placeGhosts, waitingIn } from "@/features/agent/waiting";
import { Board } from "@/features/board/board";
import { CalendarView } from "@/features/calendar/calendar-view";
import { useCalendar } from "@/features/calendar/use-calendar";
import { TimelineView } from "@/features/timeline/timeline-view";
import { useTimeline } from "@/features/timeline/use-timeline";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { Segmented } from "@/components/ui/segmented";
import { ListView } from "@/features/list/list-view";
import { listsIn, tasksIn, type Scope } from "@/features/data/workspace";
import { isFavourite, placeMenu, toggleFavourite } from "@/features/places/place-menu";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { useShell } from "@/features/shell/shell-context";
import { labelOf } from "@/features/tabs/targets";
import { BulkBar } from "@/features/tasks/bulk-bar";
import { moveStep } from "@/features/tasks/move";
import { useTaskView } from "@/features/tasks/use-task-view";
import { TaskPanel } from "@/features/task/task-panel";
import { arrange } from "@/features/views/arrange";
import { AllFiltered, NoLists } from "@/features/views/empty-view";
import { useView } from "@/features/views/use-view";
import { ViewTools } from "@/features/views/view-tools";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/cn";
import { MissingPage } from "./missing-page";
import { Overview } from "./overview";
import { projectViews, type ProjectView } from "./views";

const noGroups: never[] = [];
const noTasks: never[] = [];

/** A space, a folder or a list, looked at in one of several ways. */
export function ProjectPage({ scope }: { scope: Scope }) {
  const shell = useShell();
  if (!shell.workspace[scope.kind].has(scope.id)) return <MissingPage kind={scope.kind} />;
  return <Project scope={scope} />;
}

function Project({ scope }: { scope: Scope }) {
  const shell = useShell();
  const { workspace, settings, changeSettings, run, setOverlay } = shell;
  const today = useToday();
  const name = labelOf(scope, workspace);

  const last = settings.lastView[scope.id];
  const shown = projectViews.find((view) => view.value === last)?.value ?? (scope.kind === "space" ? "overview" : "board");
  const show = (view: ProjectView) => changeSettings({ lastView: { ...settings.lastView, [scope.id]: view } });

  const layout = shown === "overview" ? null : shown;
  const { config } = useView(scope, layout ?? "board");
  const groups = useMemo(
    () => (layout ? arrange(workspace, scope, config, today) : noGroups),
    [layout, workspace, scope, config, today],
  );
  const { waiting } = useAgent();
  const ghosts = useMemo(() => placeGhosts(layout ? waiting.ghosts : [], workspace, scope, config, today), [layout, waiting, workspace, scope, config, today]);
  const moves = useMemo(() => (layout ? movesIn(waiting, workspace, scope) : []), [layout, waiting, workspace, scope]);
  const sorted = config.sort !== null;
  const calendar = useCalendar(scope.id, layout === "calendar" ? (groups[0]?.tasks ?? noTasks) : noTasks, moves, sorted, layout === "calendar");

  /** Sections of the list that are folded away. */
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const timeline = useTimeline(scope.id, layout === "timeline" ? groups : noGroups, ghosts, moves, folded, sorted);
  const columns = useMemo(
    () => groups.filter((group) => layout === "board" || !folded.has(group.id)).map((group) => group.tasks.map((task) => task.id)),
    [groups, layout, folded],
  );
  const listColumns = useMemo(() => (layout === "list" ? [columns.flat()] : columns), [layout, columns]);
  const view = useTaskView(scope.id, layout === "calendar" ? calendar.columns : layout === "timeline" ? timeline.columns : listColumns);

  const fold = (id: string) => {
    const next = new Set(folded);
    if (!next.delete(id)) next.add(id);
    setFolded(next);
  };

  const [filtering, setFiltering] = useState(false);
  const newTaskList = () => workspace.task.get(view.current ?? "")?.listId ?? listsIn(workspace, scope)[0]?.id ?? null;
  useViewKeys({
    show: (next) => {
      if (next !== "overview") view.askFocus();
      show(next);
    },
    newTaskList,
    ...(layout && {
      filter: () => setFiltering(true),
      move: (to) => {
        const ids = view.current ? view.together(view.current) : [];
        const action =
          layout === "calendar"
            ? calendar.step(workspace.task.get(view.current ?? ""), ids, to)
            : layout === "timeline"
              ? timeline.step(ids, to)
              : moveStep(groups, ids, to, sorted);
        if (!action) return;
        if (layout !== "calendar") view.askFocus();
        run(action);
      },
    }),
    ...(layout === "timeline" && {
      stretch: (by) => {
        const action = timeline.stretch(workspace.task.get(view.current ?? ""), by);
        if (!action) return;
        view.askFocus();
        run(action);
      },
    }),
  });

  const hidesAll = config.filters.length > 0 && groups.every((group) => group.tasks.length === 0) && tasksIn(workspace, scope).length > 0;
  const empty = layout && (listsIn(workspace, scope).length === 0 ? <NoLists scope={scope} /> : hidesAll && <AllFiltered scope={scope} layout={layout} />);

  const starred = isFavourite(shell, scope);
  const tasks = { scope, groups, ghosts, config, view, sorted };
  return (
    <>
      <main className="@container relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-background">
        <header className="flex shrink-0 flex-wrap items-center gap-x-3.5 gap-y-2 px-6 pt-4 pb-3.5 @max-2xl:gap-x-2 @max-2xl:px-4.5">
          <h1 title={name} className="min-w-0 truncate text-page">
            {name}
          </h1>
          <div className="mr-auto flex">
            <IconButton
              icon={Star}
              size="sm"
              label={starred ? "Remove from favourites" : "Add to favourites"}
              aria-pressed={starred}
              className={cn(starred && "[&_svg]:fill-progress [&_svg]:text-progress")}
              onClick={() => toggleFavourite(shell, scope)}
            />
            <Menu label={name} align="start" items={placeMenu(shell, scope)} trigger={<IconButton icon={Ellipsis} size="sm" label="More" />} />
          </div>
          {/* In a narrow window the tools go on a line of their own, not one by one. */}
          <span aria-hidden className="hidden basis-full @max-2xl:block" />
          <Segmented shrinks className="@max-2xl:mr-auto" label="View" value={shown} onValueChange={show} options={projectViews} />
          {layout && <ViewTools scope={scope} layout={layout} filtering={filtering} onFiltering={setFiltering} onShow={show} />}
          <Button variant="primary" onClick={() => setOverlay({ kind: "newTask", listId: newTaskList() })}>
            <Plus /> <span className="@max-4xl:sr-only">New task</span>
          </Button>
        </header>
        <ViewSuggestions suggestions={waitingIn(waiting, workspace, scope)} className="mx-6 mb-3.5 shrink-0" />
        {layout === null && <Overview scope={scope} />}
        {empty}
        {!empty && layout === "board" && <Board {...tasks} />}
        {!empty && layout === "list" && (
          <ListView
            {...tasks}
            folded={folded}
            onFold={fold}
          />
        )}
        {!empty && layout === "calendar" && <CalendarView calendar={calendar} config={config} view={view} newTaskList={newTaskList} />}
        {!empty && layout === "timeline" && <TimelineView key={scope.id} timeline={timeline} config={config} view={view} folded={folded} onFold={fold} />}
        {layout && view.selected.size > 0 ? (
          <BulkBar ids={[...view.selected]} onClear={view.clear} />
        ) : (
          <AgentBar placeholder={layout === null ? `Ask what is next for ${name}` : "Plan next week around the overdue tasks"} />
        )}
      </main>
      {view.panel && workspace.task.has(view.panel) && (
        <TaskPanel id={view.panel} onClose={view.closePanel} onStep={view.goTo} />
      )}
    </>
  );
}
