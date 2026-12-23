import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Ellipsis, Hash, Pencil, StickyNote, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import type { Task } from "@/api";
import { AgentBar } from "@/features/agent/agent-bar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { EmptyState } from "@/components/ui/state";
import { useShown } from "@/components/ui/use-shown";
import { noteLine } from "@/features/chat/note-line";
import { showNote } from "@/features/chat/show-note";
import { messagesQuery } from "@/features/data/queries";
import { docsAround, isClosed, pathOf } from "@/features/data/workspace";
import { deleteItems } from "@/features/places/delete-items";
import { MissingPage } from "@/features/project/missing-page";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { TargetIcon } from "@/features/tabs/targets";
import { PropertyValue } from "@/features/tasks/property-value";
import { tick } from "@/features/tasks/tick";
import { cn } from "@/lib/cn";
import { formatMoment } from "@/lib/date";
import { useToday } from "@/lib/use-today";

/** Everything that has one tag. */
export function TagPage({ id }: { id: string }) {
  const shell = useShell();
  const { workspace, setOverlay } = shell;
  const tag = workspace.tag.get(id);
  const docs = workspace.structure.docs.filter((doc) => doc.tags.includes(id));
  const tasks = useMemo(() => {
    const all = workspace.tasks.filter((task) => task.tags.includes(id));
    return [...all.filter((task) => !isClosed(workspace, task)), ...all.filter((task) => isClosed(workspace, task))];
  }, [workspace, id]);
  const notes = useNotes(id);
  if (!tag) return <MissingPage kind="tag" />;
  const item = { kind: "tag", id } as const;
  return (
    <Page
      bar={<AgentBar sticky placeholder={`Ask about everything with #${tag.name}`} />}
      title={`#${tag.name}`}
      actions={
        <Menu
          label={tag.name}
          items={[
            { label: "Rename", icon: Pencil, onSelect: () => setOverlay({ kind: "rename", item }) },
            { label: "Move to Trash", icon: Trash2, destructive: true, onSelect: () => deleteItems(shell, [item]) },
          ]}
          trigger={<IconButton icon={Ellipsis} label="More" />}
        />
      }
    >
      <div className="grid max-w-200 gap-8">
        {docs.length + tasks.length === 0 && notes.messages?.length === 0 && (
          <EmptyState icon={Hash} title="Nothing has this tag">
            Add it to a task with T, under the title of a doc, or write #{tag.name} in a note.
          </EmptyState>
        )}
        {docs.length > 0 && (
          <Part title="Docs" count={docs.length}>
            {docs.map((doc) => (
              <Row
                key={doc.id}
                icon={<TargetIcon target={{ kind: "doc", id: doc.id }} workspace={workspace} />}
                title={doc.title}
                place={docsAround(workspace, doc.id).map((parent) => parent.title).join(" / ")}
                onOpen={() => shell.open({ kind: "doc", id: doc.id })}
              />
            ))}
          </Part>
        )}
        {tasks.length > 0 && <Tasks tasks={tasks} />}
        {notes.messages && notes.messages.length > 0 && (
          <Part title="Notes" count={notes.earlier ? undefined : notes.messages.length}>
            {notes.messages.toReversed().map((note) => (
              <Row
                key={note.id}
                icon={<StickyNote aria-hidden className="size-4 shrink-0 stroke-[1.75]" />}
                title={noteLine(note.body)}
                place={formatMoment(note.createdAt)}
                onOpen={() => showNote(shell, note.id)}
              />
            ))}
            {notes.earlier && (
              <li className="pt-2">
                <Button variant="ghost" onClick={notes.showMore}>
                  Show older notes
                </Button>
              </li>
            )}
          </Part>
        )}
      </div>
    </Page>
  );
}

/** The notes with a tag, the newest ones first. */
function useNotes(tag: string) {
  const [limit, setLimit] = useState(50);
  const { data } = useQuery({ ...messagesQuery({ limit, tag, including: null }), placeholderData: keepPreviousData });
  return { ...data, showMore: () => setLimit(limit + 50) };
}

function Tasks({ tasks }: { tasks: Task[] }) {
  const shell = useShell();
  const { workspace, open } = shell;
  const today = useToday();
  const { limit, more } = useShown(tasks.length, 100);
  return (
    <Part title="Tasks" count={tasks.length}>
      {tasks.slice(0, limit).map((task) => {
        const closed = isClosed(workspace, task);
        return (
          <Row
            key={task.id}
            icon={<Checkbox hideLabel label={`Done: ${task.title}`} checked={closed} onCheckedChange={(done) => tick(shell, task, done)} />}
            title={task.title}
            closed={closed}
            place={pathOf(workspace, { kind: "task", id: task.id }).at(-1)?.name ?? ""}
            onOpen={() => open({ kind: "task", id: task.id })}
          >
            <PropertyValue by="due" task={task} workspace={workspace} today={today} />
          </Row>
        );
      })}
      {more && <li className="pt-2">{more}</li>}
    </Part>
  );
}

function Part({ title, count, children }: { title: string; count: number | undefined; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="flex items-baseline gap-2 pb-1.5 text-section">
        {title} <span className="text-meta font-normal text-muted-foreground tabular-nums">{count}</span>
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

type RowProps = { icon: ReactNode; title: string; place: string; closed?: boolean; onOpen: () => void; children?: ReactNode };

function Row({ icon, title, place, closed = false, onOpen, children }: RowProps) {
  return (
    <li className="flex min-h-10 items-center gap-3 border-b">
      {icon}
      <button
        type="button"
        onClick={onOpen}
        className={cn("min-w-0 flex-1 truncate rounded-sm text-left underline-offset-4 hover:underline", closed && "text-muted-foreground line-through")}
      >
        {title}
      </button>
      <span className="flex max-w-2/5 shrink-0 items-center gap-3 text-meta text-muted-foreground">
        {children}
        <span className="truncate">{place}</span>
      </span>
    </li>
  );
}
