import { useQuery } from "@tanstack/react-query";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { AgentMark } from "@/components/agent/agent-mark";
import type { AppError, Happened, TimelineEntry } from "@/api";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { LightText } from "@/components/ui/light-text";
import { ContextMenu, Menu, type MenuItem } from "@/components/ui/menu";
import { ErrorState, Loading } from "@/components/ui/state";
import { toast } from "@/components/ui/toast";
import { Composer } from "@/features/chat/composer";
import { EditNote } from "@/features/chat/edit-note";
import { timelineQuery } from "@/features/data/queries";
import { useViewKeys } from "@/features/shortcuts/view-keys";
import { useShell } from "@/features/shell/shell-context";
import { CategoryMark } from "@/features/tasks/status-mark";
import { formatMoment } from "@/lib/date";
import { useToday } from "@/lib/use-today";
import { Section } from "./section";
import { shown, told } from "./told";
import { openLink } from "./use-changes";

/** How many changes show at first. Comments always do. */
const MOST = 20;

type Comment = TimelineEntry & { what: Extract<Happened, { kind: "comment" }> };
type Change = TimelineEntry & { what: Exclude<Happened, { kind: "comment" }> };
const isComment = (entry: TimelineEntry): entry is Comment => entry.what.kind === "comment";

/** My comments between what was changed, in the order it happened, and a field for the next one. */
export function Activity({ taskId }: { taskId: string }) {
  const { write } = useShell();
  const { data, error, refetch } = useQuery(timelineQuery(taskId));
  const [most, setMost] = useState(MOST);
  const list = useRef<HTMLUListElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  // Find gives the focus back to where it was as it closes, so this comes after.
  useViewKeys({ comment: () => setTimeout(() => field.current?.focus()) });
  const { entries, left } = shown(data ?? [], most);

  return (
    <Section title="Activity">
      {left > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2.5"
          onClick={() => {
            setMost(Infinity);
            list.current?.focus({ preventScroll: true });
          }}
        >
          Show {left} earlier {left === 1 ? "change" : "changes"}
        </Button>
      )}
      {error && !data && <ErrorState title="The activity did not load" message={error.message} onRetry={() => void refetch()} />}
      {!error && !data && <Loading label="Loading the activity" />}
      <ul ref={list} tabIndex={-1} aria-label="Activity" className="grid grid-cols-1 outline-none">
        {entries.map((entry) => (isComment(entry) ? <CommentCard key={entry.id} comment={entry} /> : <ChangeRow key={entry.id} change={entry as Change} />))}
      </ul>
      <Composer
        key={taskId}
        ref={field}
        draft={taskId}
        label="Write a comment"
        send="Keep this comment"
        kept="Your comment is still here."
        className="mt-2.5 rounded-xl p-1.5 pl-3.5"
        onSend={(body) => write({ kind: "addComment", taskId, body }).then(() => undefined, (refused: AppError) => refused.message)}
      />
    </Section>
  );
}

const icon = "size-4 shrink-0 stroke-[1.75]";

function ChangeRow({ change: { what, at, byAi } }: { change: Change }) {
  const { icon: Icon, text } = told(what, useToday());
  return (
    <li className="flex min-h-9 items-center gap-3 px-2.25 text-muted-foreground">
      {byAi ? <AgentMark className="size-4" /> : Icon ? <Icon aria-hidden className={icon} /> : <CategoryMark category={(what.kind === "status" && what.category) || "notStarted"} className="size-4 shrink-0" />}
      <p className="min-w-0 flex-1 truncate" title={text}>
        {text}
        {byAi && ". You approved it."}
      </p>
      <When at={at} byAi={byAi} approved />
    </li>
  );
}

/** I made the change, unless it says so. */
function When({ at, byAi, edited = false, approved = false }: { at: string; byAi: boolean; edited?: boolean; approved?: boolean }) {
  return (
    <span className="shrink-0 text-meta text-muted-foreground tabular-nums">
      {byAi ? approved ? <span className="sr-only">The agent, </span> : "The agent, " : <span className="sr-only">You, </span>}
      <time dateTime={at}>{formatMoment(at)}</time>
      {edited && ", edited"}
    </span>
  );
}

function CommentCard({ comment: { id, at, byAi, what } }: { comment: Comment }) {
  const { run, write, undo } = useShell();
  const [editing, setEditing] = useState(false);
  const items: MenuItem[] = [
    { label: "Edit", icon: Pencil, onSelect: () => setEditing(true) },
    "separator",
    {
      label: "Move to Trash",
      icon: Trash2,
      destructive: true,
      onSelect: () => {
        run({ kind: "delete", items: [{ kind: "comment", id }] });
        toast({ message: "Moved the comment to the Trash.", action: { label: "Undo", onSelect: undo } });
      },
    },
  ];
  return (
    // The text of a field has a menu of its own.
    <ContextMenu items={items} disabled={editing}>
      <li tabIndex={-1} data-comment={id} className="group/comment my-1.5 grid grid-cols-1 gap-1 rounded-lg border bg-card px-3.5 py-2.5">
        {/* It takes no room of its own: the time makes place for it. */}
        <div className="flex h-5 items-center justify-between gap-3">
          <When at={at} byAi={byAi} edited={what.edited} />
          {!editing && (
            <span className="-mr-1.5 opacity-0 transition-opacity duration-150 group-focus-within/comment:opacity-100 group-hover/comment:opacity-100 has-data-[state=open]:opacity-100">
              <Menu label="Comment" items={items} trigger={<IconButton icon={Ellipsis} size="sm" label="More for this comment" />} />
            </span>
          )}
        </div>
        {editing ? (
          <EditNote
            label="Comment"
            body={what.body}
            onSave={(body) => write({ kind: "editComment", id, body }).then(() => undefined, (refused: AppError) => refused.message)}
            onDone={() => setEditing(false)}
          />
        ) : (
          <LightText text={what.body} onOpenLink={openLink} />
        )}
      </li>
    </ContextMenu>
  );
}
