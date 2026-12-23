import { useQuery } from "@tanstack/react-query";
import { FileText, Hash, Link, ListChecks, MessageSquare, MessagesSquare, PanelsTopLeft, RotateCcw, SlidersHorizontal, StickyNote, Timer, Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AppError, ItemKind, TrashItem } from "@/api";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { EmptyState, ErrorState, Loading } from "@/components/ui/state";
import { toast } from "@/components/ui/toast";
import { useShown } from "@/components/ui/use-shown";
import { trashQuery } from "@/features/data/queries";
import { kindNames } from "@/features/data/writer";
import { Page } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { formatMoment } from "@/lib/date";
import { CircleDashed, CircleDot, Folder, Layers, List, SquareCheck } from "lucide-react";

const icons: Record<ItemKind, LucideIcon> = {
  space: Layers,
  folder: Folder,
  list: List,
  status: CircleDot,
  task: SquareCheck,
  checklistItem: ListChecks,
  tag: Hash,
  field: SlidersHorizontal,
  fieldOption: SlidersHorizontal,
  resource: Link,
  view: PanelsTopLeft,
  doc: FileText,
  timeEntry: Timer,
  message: StickyNote,
  comment: MessageSquare,
  suggestion: CircleDashed,
  conversation: MessagesSquare,
};

/** Everything that was deleted. It stays here until I empty it. */
export function TrashPage() {
  const { data, error, refetch } = useQuery(trashQuery);
  const [emptying, setEmptying] = useState(false);
  const some = data !== undefined && data.length > 0;
  return (
    <Page title="Trash" actions={some && <Button onClick={() => setEmptying(true)}>Empty Trash</Button>}>
      {error && <ErrorState title="The Trash could not be read" message={error.message} onRetry={() => void refetch()} />}
      {!data && !error && <Loading label="Loading the Trash" />}
      {data?.length === 0 && (
        <EmptyState icon={Trash2} title="The Trash is empty">
          What you delete comes here. It stays until you empty the Trash, so you can always put it back.
        </EmptyState>
      )}
      {some && <Deleted items={data} />}
      {emptying && <EmptyTrash count={data?.length ?? 0} onClose={() => setEmptying(false)} />}
    </Page>
  );
}

function Deleted({ items }: { items: TrashItem[] }) {
  const { write } = useShell();
  const { limit, more } = useShown(items.length, 100);
  const list = useRef<HTMLUListElement>(null);
  /** The row whose button was used. The one that takes its place gets the focus. */
  const used = useRef<number | null>(null);
  useEffect(() => {
    if (used.current === null) return;
    const buttons = list.current?.querySelectorAll("button");
    buttons?.[Math.min(used.current, buttons.length - 1)]?.focus();
    used.current = null;
  }, [items]);

  function restore(entry: TrashItem, index: number) {
    used.current = index;
    write({ kind: "restore", items: [entry.item] }).then(
      () => toast({ message: `Put “${entry.name}” back.` }),
      (error: AppError) => {
        used.current = null;
        toast({ message: error.message, tone: "error" });
      },
    );
  }

  return (
    <>
      <ul ref={list} aria-label="Deleted" className="border-t">
        {items.slice(0, limit).map((entry, index) => {
          const { item, name, place, deletedAt } = entry;
          const Icon = icons[item.kind];
          const [kind] = kindNames[item.kind];
          return (
            <li key={`${item.kind} ${item.id}`} className="flex min-h-13 items-center gap-3 border-b px-2 py-1.5">
              <Icon aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p title={name} className="truncate">
                  {name}
                </p>
                <p className="truncate text-meta text-muted-foreground first-letter:uppercase">
                  {kind}
                  {place && ` from ${place}`}
                </p>
              </div>
              <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{formatMoment(deletedAt)}</span>
              <Button size="sm" aria-label={`Restore ${name}`} onClick={() => restore(entry, index)}>
                <RotateCcw /> Restore
              </Button>
            </li>
          );
        })}
      </ul>
      {more && <div className="pt-3">{more}</div>}
    </>
  );
}

function EmptyTrash({ count, onClose }: { count: number; onClose: () => void }) {
  const { write } = useShell();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  return (
    <Confirm
      title="Empty the Trash?"
      action={count === 1 ? "Delete 1 item for good" : `Delete ${count} items for good`}
      pending={pending}
      error={error}
      onClose={onClose}
      onConfirm={() => {
        setPending(true);
        write({ kind: "emptyTrash" }).then(
          () => {
            onClose();
            toast({ message: "The Trash is empty." });
          },
          (reason: AppError) => {
            setPending(false);
            setError(reason.message);
          },
        );
      }}
    >
      This also removes everything inside them. Undo cannot bring it back, only an older backup can.
    </Confirm>
  );
}
