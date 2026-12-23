import { FilePlus2, ListPlus, Pencil, StickyNote, Trash2, Ellipsis } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import type { AppError, Message } from "@/api";
import { IconButton } from "@/components/ui/icon-button";
import { LightText } from "@/components/ui/light-text";
import { ContextMenu, Menu, type MenuItem } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { isClosed } from "@/features/data/workspace";
import { editsOf, read } from "@/features/capture/read";
import { PickDoc } from "@/features/docs/pick-doc";
import { useShell } from "@/features/shell/shell-context";
import { labelOf, TargetIcon, type ItemTarget } from "@/features/tabs/targets";
import { complain, openLink } from "@/features/task/use-changes";
import { dayOf } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { formatMoment, formatTime } from "@/lib/date";
import { EditNote } from "./edit-note";
import { noteLine } from "./note-line";
import { NoteSuggestions } from "./note-suggestions";

type NoteProps = { note: Message; /** The one the Tab key goes to. */ reachable: boolean; onFocus: () => void };

/** One note, what it became, and what can be done with it. */
export function Note({ note, reachable, onFocus }: NoteProps) {
  const shell = useShell();
  const { workspace, open, run, write, undo, setOverlay } = shell;
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const task = workspace.task.get(note.taskId ?? "");
  const doc = workspace.doc.get(note.docId ?? "");

  const toTask = () => {
    // “Tomorrow” is the day after the note was written.
    const { title, ...reading } = read(note.body, dayOf(note.createdAt), { kind: "task" });
    setOverlay({ kind: "newTask", listId: null, message: note.id, title, edits: editsOf(reading) });
  };
  const remove = () => {
    run({ kind: "delete", items: [{ kind: "message", id: note.id }] });
    toast({ message: "Moved the note to the Trash.", action: { label: "Undo", onSelect: undo } });
  };
  const items: MenuItem[] = [
    { label: "Turn into a task", icon: ListPlus, keys: ["T"], disabled: task !== undefined, onSelect: toTask },
    { label: "Add to a doc", icon: FilePlus2, keys: ["D"], onSelect: () => setAdding(true) },
    { label: "Edit", icon: Pencil, keys: ["Enter"], onSelect: () => setEditing(true) },
    "separator",
    { label: "Move to Trash", icon: Trash2, keys: ["Delete"], destructive: true, onSelect: remove },
  ];

  function onKeyDown(event: KeyboardEvent<HTMLLIElement>) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const act = { Enter: () => setEditing(true), F2: () => setEditing(true), KeyT: task ? undefined : toTask, KeyD: () => setAdding(true), Delete: remove }[event.code];
    if (!act) return;
    event.preventDefault();
    event.stopPropagation();
    act();
  }

  return (
    // The text of a field has a menu of its own.
    <ContextMenu items={items} disabled={editing}>
      <li
        data-note={note.id}
        tabIndex={reachable ? 0 : -1}
        aria-label={`${noteLine(note.body)}, ${formatMoment(note.createdAt)}`}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        className="group/note relative grid grid-cols-[1.125rem_minmax(0,1fr)_auto] gap-x-4.5 rounded-lg px-3 py-2.5 -outline-offset-2 transition-colors duration-150 hover:bg-muted"
      >
        <StickyNote aria-hidden className="mt-1 size-4.5 stroke-[1.75] text-muted-foreground" />
        <div className="grid min-w-0 grid-cols-1 gap-2">
          {editing ? (
            <EditNote
              body={note.body}
              onSave={(body) => write({ kind: "editMessage", id: note.id, body }).then(() => undefined, (error: AppError) => error.message)}
              onDone={() => setEditing(false)}
            />
          ) : (
            <LightText text={note.body} onOpenLink={openLink} tag={(name) => <Tag name={name} />} />
          )}
          <NoteSuggestions id={note.id} />
          {(task ?? doc) && (
            <div className="flex flex-wrap gap-2">
              {task && <Became target={{ kind: "task", id: task.id }} closed={isClosed(workspace, task)} />}
              {doc && <Became target={{ kind: "doc", id: doc.id }} />}
            </div>
          )}
        </div>
        <time dateTime={note.createdAt} title={formatMoment(note.createdAt)} className="mt-1 text-meta text-muted-foreground tabular-nums">
          {formatTime(note.createdAt)}
        </time>
        {!editing && (
          <div className="absolute top-1.5 right-14 flex rounded-md bg-muted opacity-0 transition-opacity duration-150 group-focus-within/note:opacity-100 group-hover/note:opacity-100 has-data-[state=open]:opacity-100">
            {!task && <IconButton icon={ListPlus} size="sm" label="Turn into a task" tabIndex={reachable ? 0 : -1} onClick={toTask} />}
            <Menu label="Note" items={items} trigger={<IconButton icon={Ellipsis} size="sm" label="More" tabIndex={reachable ? 0 : -1} />} />
          </div>
        )}
        {adding && (
          <PickDoc
            onClose={() => setAdding(false)}
            onPick={(id, title) =>
              write({ kind: "messageToDoc", id: note.id, docId: id }).then(
                () => toast({ message: `Added the note to “${title}”.`, action: { label: "Open", onSelect: () => open({ kind: "doc", id }) } }),
                (error: AppError) => complain(error.message),
              )
            }
          />
        )}
      </li>
    </ContextMenu>
  );
}

/** A tag that exists opens. */
function Tag({ name }: { name: string }) {
  const { workspace, open } = useShell();
  const tag = workspace.structure.tags.find((known) => known.name.toLowerCase() === name.toLowerCase());
  if (!tag) return `#${name}`;
  return (
    <button
      type="button"
      onClick={() => open({ kind: "tag", id: tag.id })}
      className="rounded-sm text-left text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
    >
      #{tag.name}
    </button>
  );
}

/** What the note became. */
function Became({ target, closed = false }: { target: ItemTarget; closed?: boolean }) {
  const { workspace, open } = useShell();
  const label = labelOf(target, workspace);
  return (
    <button
      type="button"
      title={label}
      onClick={() => open(target)}
      className="press inline-flex min-h-7.5 max-w-full items-center gap-2 rounded-md border bg-background px-2.5 py-0.5 text-left hover:bg-accent"
    >
      <TargetIcon target={target} workspace={workspace} className="size-4" />
      <span className={cn("truncate", closed && "text-muted-foreground line-through")}>{label}</span>
    </button>
  );
}
