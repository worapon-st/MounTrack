import { FolderPlus, ListPlus, PanelRight } from "lucide-react";
import type { Project } from "@/api";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { EmptyState } from "@/components/ui/state";
import { listsIn, type Scope } from "@/features/data/workspace";
import { PlaceRows, useCounts } from "@/features/places/place-rows";
import { useShell } from "@/features/shell/shell-context";
import { ProgressPanel } from "@/features/progress/progress-panel";
import { cn } from "@/lib/cn";
import { labelOf, TargetIcon } from "@/features/tabs/targets";
import { Chip } from "@/features/tasks/chip";
import { DueLabel } from "@/features/tasks/due-label";
import { useToday } from "@/lib/use-today";
import { LatestChanges } from "./latest-changes";
import { nextUp } from "./next-up";
import { ProjectProperties } from "./project-properties";
import { ProjectText } from "./project-text";
import { PropertyRow, quietChip } from "./property-row";
import { Resources } from "./resources";
import { useEditProject } from "./use-edit-project";

/** What a place is about, before its tasks. */
export function Overview({ scope }: { scope: Scope }) {
  const { workspace, settings, changeSettings } = useShell();
  const project = scope.kind === "space" ? undefined : workspace[scope.kind].get(scope.id)?.project;
  return (
    <div className="scroll-quiet flex min-h-0 flex-1 items-start justify-between gap-6 overflow-y-auto pr-6 @max-3xl:flex-col @max-3xl:justify-start @max-3xl:pr-0">
      <div className="grid w-full max-w-189 min-w-0 grid-cols-1 gap-8 px-12 pt-3 pb-12 @max-3xl:pb-0">
        <div>
          <span aria-hidden className="mb-3.5 grid size-11.5 place-items-center rounded-lg bg-muted">
            <TargetIcon target={scope} workspace={workspace} className="size-6" />
          </span>
          <h2 className="text-task wrap-anywhere">{labelOf(scope, workspace)}</h2>
          {project && <Facts scope={scope} project={project} />}
        </div>
        {project && (
          <section aria-label="Description" className="grid grid-cols-1 gap-2">
            <h3 className="text-section">Description</h3>
            <Description scope={scope} project={project} />
          </section>
        )}
        {scope.kind !== "list" && <Contents scope={scope} />}
        {project && (
          <section aria-label="Latest changes" className="grid grid-cols-1 gap-1.5">
            <h3 className="text-section">Latest changes</h3>
            <LatestChanges scope={scope} />
          </section>
        )}
      </div>
      {project && (
        <aside
          className={cn(
            "shrink-0 pb-12 @max-3xl:w-full @max-3xl:max-w-189 @max-3xl:px-12",
            settings.progressHidden ? "@max-3xl:order-first @max-3xl:pb-0" : "w-85",
          )}
        >
          {settings.progressHidden ? (
            <IconButton icon={PanelRight} size="sm" label="Show progress" onClick={() => changeSettings({ progressHidden: false })} />
          ) : (
            <ProgressPanel key={scope.id} scope={scope} project={project} />
          )}
        </aside>
      )}
    </div>
  );
}

type ProjectProps = { scope: Scope; project: Project };

function Facts({ scope, project }: ProjectProps) {
  const { workspace, open } = useShell();
  const today = useToday();
  const edit = useEditProject(scope);
  const next = nextUp(workspace, scope);
  return (
    <>
      <div className="pt-2.5 pb-5">
        <ProjectText
          single
          label="Summary"
          placeholder="Add a summary"
          value={project.summary}
          onSave={(to) => edit({ set: "summary", to })}
          className="text-muted-foreground focus:text-foreground"
        />
      </div>
      <div className="grid grid-cols-1 gap-1.5">
        <ProjectProperties scope={scope} project={project} />
        <Resources scope={scope} />
        <PropertyRow label="Next up">
          {next ? (
            <Chip label="Open" className={quietChip} onClick={() => open({ kind: "task", id: next.id })}>
              <TargetIcon target={{ kind: "task", id: next.id }} workspace={workspace} />
              <span className="truncate">{next.title}</span>
              {next.dueDate && (
                <DueLabel
                  icon={false}
                  date={next.dueDate}
                  today={today}
                  closed={false}
                  className={next.dueDate < today ? "text-meta" : "text-meta text-muted-foreground"}
                />
              )}
            </Chip>
          ) : (
            <span className="px-2.5 py-1.75 text-muted-foreground">No open tasks</span>
          )}
        </PropertyRow>
      </div>
    </>
  );
}

function Description({ scope, project }: ProjectProps) {
  const edit = useEditProject(scope);
  return (
    <ProjectText
      label="Description"
      placeholder="Add a description"
      value={project.description}
      onSave={(to) => edit({ set: "description", to })}
    />
  );
}

/** The folders and lists of a space, or the lists of a folder. */
function Contents({ scope }: { scope: Scope }) {
  const { workspace, setOverlay } = useShell();
  const counts = useCounts();
  const isSpace = scope.kind === "space";
  const spaceId = isSpace ? scope.id : (workspace.folder.get(scope.id)?.spaceId ?? "");
  const newList = () => setOverlay({ kind: "newList", spaceId, folderId: isSpace ? null : scope.id });
  const empty =
    listsIn(workspace, scope).length === 0 && !(isSpace && workspace.structure.folders.some((folder) => folder.spaceId === scope.id));

  if (empty) {
    return (
      <EmptyState
        icon={ListPlus}
        title="No lists yet"
        action={
          <Button variant="primary" onClick={newList}>
            <ListPlus /> Create list
          </Button>
        }
      >
        A list holds tasks, such as Reading list. Give it a summary and dates, and it becomes a project.
      </EmptyState>
    );
  }
  return (
    <section aria-label="Lists">
      <header className="flex flex-wrap items-center gap-2 pb-2.5">
        <h3 className="mr-auto text-section">{isSpace ? "Folders and lists" : "Lists"}</h3>
        {isSpace && (
          <Button size="sm" onClick={() => setOverlay({ kind: "newFolder", spaceId })}>
            <FolderPlus /> New folder
          </Button>
        )}
        <Button size="sm" onClick={newList}>
          <ListPlus /> New list
        </Button>
      </header>
      <PlaceRows scope={scope} counts={counts} />
    </section>
  );
}
