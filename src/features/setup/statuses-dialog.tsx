import { Ellipsis, Trash2 } from "lucide-react";
import { useState } from "react";
import type { AppError, ItemRef, Status, StatusCategory } from "@/api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { Popover } from "@/components/ui/popover";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { nameOf } from "@/features/places/delete-items";
import { useShell } from "@/features/shell/shell-context";
import { categories, categoryNames } from "@/features/tasks/names";
import { CategoryOptions } from "@/features/tasks/options";
import { StatusMark } from "@/features/tasks/status-mark";
import { AddRow } from "./add-row";
import { NameField } from "./name-field";
import { orderItems } from "./order-items";

/** The statuses of a space, or of a list that has its own. */
export function StatusesDialog({ owner, onClose }: { owner: ItemRef; onClose: () => void }) {
  const { workspace, run, write } = useShell();
  const [category, setCategory] = useState<StatusCategory>("active");
  const isList = owner.kind === "list";
  const { statuses } = workspace.structure;
  const own = statuses.filter((status) => (isList ? status.listId === owner.id : status.listId === null && status.spaceId === owner.id));
  const shared = isList && own.length === 0;
  const shown = shared ? workspace.statusesOf(owner.id) : own;
  const spaceName = workspace.space.get(workspace.list.get(owner.id)?.spaceId ?? "")?.name;

  return (
    <Dialog title={`Statuses of ${nameOf(workspace, owner)}`} onClose={onClose} className="top-[10vh] w-[min(34rem,calc(100vw-2rem))]">
      <div className="scroll-quiet grid max-h-[70vh] gap-4 overflow-y-auto px-5 pt-1.5 pb-5">
        <p className="text-muted-foreground">
          The ring shows what a status means: not started, active, done or cancelled. Places that mix lists group by that.
        </p>
        {isList && (
          <Segmented
            label="Which statuses this list uses"
            value={shared ? "space" : "own"}
            onValueChange={(value) => run({ kind: "setOwnStatuses", listId: owner.id, own: value === "own" })}
            options={[
              { value: "space", label: `Same as ${spaceName ?? "the space"}` },
              { value: "own", label: "Its own" },
            ]}
          />
        )}
        <ul className="border-t">
          {shown.map((status) =>
            shared ? (
              <li key={status.id} className="flex h-11 items-center gap-3 border-b px-2 text-muted-foreground">
                <StatusMark status={status} step={workspace.step.get(status.id)} />
                {status.name}
              </li>
            ) : (
              <StatusRow key={status.id} status={status} all={own} />
            ),
          )}
        </ul>
        {!shared && (
          <AddRow
            label="New status"
            placeholder="Waiting for someone"
            onAdd={(name) => write({ kind: "createStatus", owner, name, category })}
          >
            <Select
              label="What it means"
              value={category}
              options={categories.map((value) => ({ value, label: categoryNames[value] }))}
              onValueChange={(value) => setCategory(value as StatusCategory)}
            />
          </AddRow>
        )}
      </div>
    </Dialog>
  );
}

function StatusRow({ status, all }: { status: Status; all: Status[] }) {
  const { workspace, run } = useShell();
  const [deleting, setDeleting] = useState(false);
  const item = { kind: "status", id: status.id } as const;
  const used = workspace.tasks.filter((task) => task.statusId === status.id).length;
  return (
    <li className="border-b py-1">
      <div className="flex min-h-9 items-center gap-1">
        <Popover
          label="What it means"
          trigger={
            <button
              type="button"
              aria-label={`${status.name} means ${categoryNames[status.category].toLowerCase()}`}
              className="press grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted"
            >
              <StatusMark status={status} step={workspace.step.get(status.id)} />
            </button>
          }
        >
          {(close) => (
            <CategoryOptions
              value={status.category}
              onPick={(category) => {
                run({ kind: "setStatusCategory", id: status.id, category });
                close();
              }}
            />
          )}
        </Popover>
        <NameField item={item} name={status.name} label={`Name of ${status.name}`} />
        <span className="shrink-0 px-2 text-meta text-muted-foreground tabular-nums">
          {used} {used === 1 ? "task" : "tasks"}
        </span>
        <Menu
          label={status.name}
          trigger={<IconButton icon={Ellipsis} size="sm" label={`More for ${status.name}`} />}
          items={[
            ...orderItems(run, item, all.map((other) => other.id)),
            "separator",
            { label: "Delete", icon: Trash2, destructive: true, disabled: all.length === 1, onSelect: () => setDeleting(true) },
          ]}
        />
      </div>
      {deleting && <DeleteStatus status={status} used={used} others={all.filter((other) => other !== status)} onClose={() => setDeleting(false)} />}
    </li>
  );
}

type DeleteStatusProps = { status: Status; used: number; others: Status[]; onClose: () => void };

/** The tasks have to go somewhere, also the ones in the Trash. */
function DeleteStatus({ status, used, others, onClose }: DeleteStatusProps) {
  const { write } = useShell();
  const [replacement, setReplacement] = useState(
    (others.find((other) => other.category === status.category) ?? others[0])?.id ?? "",
  );
  const [error, setError] = useState<string>();
  return (
    <form
      className="mt-1 mb-2 grid gap-2.5 rounded-lg bg-muted p-3"
      onSubmit={(event) => {
        event.preventDefault();
        write({ kind: "deleteStatus", id: status.id, replacement }).catch((reason: AppError) => setError(reason.message));
      }}
    >
      <label className="flex flex-wrap items-center gap-2.5">
        {used > 0 ? `Move its ${used} ${used === 1 ? "task" : "tasks"} to` : "Tasks in the Trash go to"}
        <Select
          autoFocus
          label="Move its tasks to"
          value={replacement}
          options={others.map(({ id, name }) => ({ value: id, label: name }))}
          onValueChange={setReplacement}
        />
      </label>
      {error && (
        <p role="alert" className="text-meta text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button size="sm" type="submit" variant="destructive">
          Delete “{status.name}”
        </Button>
      </div>
    </form>
  );
}
