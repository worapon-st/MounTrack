import { CalendarDays, Hash } from "lucide-react";
import { useState } from "react";
import type { AppError, Priority, TaskEdit } from "@/api";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { Keys } from "@/components/ui/keys";
import { PriorityIcon } from "@/components/ui/priority-icon";
import { TextArea } from "@/components/ui/text-area";
import { toast } from "@/components/ui/toast";
import { useShell } from "@/features/shell/shell-context";
import { TargetIcon } from "@/features/tabs/targets";
import { useToday } from "@/lib/use-today";
import { ChipPicker } from "./chip";
import { DueLabel } from "./due-label";
import { priorityNames } from "./names";
import { ListOptions, PriorityOptions, StatusOptions, TagOptions } from "./options";
import { StatusMark } from "./status-mark";

type NewTaskDialogProps = {
  listId: string | null;
  title?: string | undefined;
  /** The note that becomes this task. */
  message?: string | undefined;
  /** What the task starts with, such as the status of the column it was added in. */
  edits?: TaskEdit[] | undefined;
  onClose: () => void;
};

const find = <K extends TaskEdit["set"]>(edits: TaskEdit[], set: K) =>
  edits.find((edit) => edit.set === set)?.to as Extract<TaskEdit, { set: K }>["to"] | undefined;

export function NewTaskDialog({ listId, title: typed = "", message, edits = [], onClose }: NewTaskDialogProps) {
  const { workspace, write, open } = useShell();
  const today = useToday();
  const [list, setList] = useState(listId ?? workspace.structure.lists[0]?.id ?? "");
  const [title, setTitle] = useState(typed);
  const [description, setDescription] = useState(find(edits, "description") ?? "");
  const [statusId, setStatus] = useState<string | null>(find(edits, "status") ?? null);
  const [priority, setPriority] = useState<Priority>(find(edits, "priority") ?? "none");
  const [due, setDue] = useState<string | null>(find(edits, "due") ?? null);
  const [time, setTime] = useState<string | null>(find(edits, "dueTime") ?? null);
  const repeat = find(edits, "repeat") ?? null;
  const [tags, setTags] = useState(() => edits.flatMap((edit) => (edit.set === "addTag" ? [edit.to] : [])));
  const [error, setError] = useState<string>();

  const statuses = workspace.statusesOf(list);
  const status = statuses.find((candidate) => candidate.id === statusId) ?? statuses[0];
  const same = (a: string, b: string | undefined) => a.toLowerCase() === b?.toLowerCase();
  const tagIds = workspace.structure.tags.filter((tag) => tags.some((name) => same(name, tag.name))).map((tag) => tag.id);

  async function create(another: boolean) {
    try {
      const chosen: TaskEdit[] = [
        ...(status ? [{ set: "status", to: status.id } as const] : []),
        { set: "priority", to: priority },
        { set: "due", to: due },
        ...(due && time ? [{ set: "dueTime", to: time } as const] : []),
        ...(due && repeat ? [{ set: "repeat", to: repeat } as const] : []),
        ...(description ? [{ set: "description", to: description } as const] : []),
        ...tags.map((name) => ({ set: "addTag", to: name }) as const),
      ];
      const { id } = await write(
        message
          ? { kind: "messageToTask", id: message, listId: list, title, edits: chosen }
          : { kind: "createTask", listId: list, parentId: null, title, edits: chosen },
      );
      if (another && !message) {
        setTitle("");
        setDescription("");
        return;
      }
      onClose();
      if (id) toast({ message: `Created “${title.trim()}”.`, action: { label: "Open", onSelect: () => open({ kind: "task", id }) } });
    } catch (reason) {
      setError((reason as AppError).message);
    }
  }

  return (
    <Dialog title="New task" hideTitle onClose={onClose} className="w-[min(40rem,calc(100vw-2rem))]">
      <form
        noValidate
        className="grid gap-3 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void create(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing) return;
          event.preventDefault();
          void create(true);
        }}
      >
        <input
          autoFocus
          aria-label="Title"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "new-task-error" : undefined}
          autoComplete="off"
          placeholder="What needs doing?"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setError(undefined);
          }}
          className="w-full bg-transparent text-section font-semibold outline-none placeholder:text-muted-foreground"
        />
        {error && (
          <p id="new-task-error" role="alert" className="text-meta text-destructive">
            {error}
          </p>
        )}
        <TextArea
          label="Description"
          placeholder="Add a description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="scroll-quiet max-h-[30vh] min-h-16 overflow-y-auto text-ui"
        />
        <div className="flex flex-wrap gap-2">
          <ChipPicker
            label="List"
            empty={!list}
            picker={(close) => (
              <ListOptions workspace={workspace} value={list} onPick={(id) => (setList(id), close())} />
            )}
          >
            <TargetIcon target={{ kind: "list", id: list }} workspace={workspace} />
            <span className="truncate">{workspace.list.get(list)?.name ?? "Choose a list"}</span>
          </ChipPicker>
          {status && (
            <ChipPicker
              label="Status"
              picker={(close) => (
                <StatusOptions
                  workspace={workspace}
                  statuses={statuses}
                  value={status.id}
                  onPick={(id) => (setStatus(id), close())}
                />
              )}
            >
              <StatusMark status={status} step={workspace.step.get(status.id)} />
              <span className="truncate">{status.name}</span>
            </ChipPicker>
          )}
          <ChipPicker
            label="Priority"
            empty={priority === "none"}
            picker={(close) => <PriorityOptions value={priority} onPick={(to) => (setPriority(to), close())} />}
          >
            <PriorityIcon priority={priority} />
            {priority === "none" ? "Priority" : priorityNames[priority]}
          </ChipPicker>
          <ChipPicker
            label="Due date"
            empty={due === null}
            picker={(close) => <DatePicker label="Due date" value={due} time={time} onChange={(to) => (setDue(to), close())} onTimeChange={setTime} />}
          >
            <CalendarDays aria-hidden />
            {due ? <DueLabel date={due} time={time} today={today} closed={false} icon={false} repeats={repeat !== null} /> : "Due date"}
          </ChipPicker>
          <ChipPicker
            label="Tags"
            empty={tags.length === 0}
            picker={
              <TagOptions
                workspace={workspace}
                value={tagIds}
                onAdd={(name) => setTags((now) => (now.some((other) => same(other, name)) ? now : [...now, name]))}
                onRemove={(id) => setTags((now) => now.filter((name) => !same(name, workspace.tag.get(id)?.name)))}
              />
            }
          >
            <Hash aria-hidden />
            <span className="truncate">{tags.length > 0 ? tags.join(", ") : "Tags"}</span>
          </ChipPicker>
        </div>
        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="flex items-center gap-2 text-meta text-muted-foreground">
            {message ? (
              "The note stays, with a link to the task."
            ) : (
              <>
                <Keys keys={["Ctrl", "Enter"]} /> creates it and starts another
              </>
            )}
          </p>
          <div className="flex gap-2.5">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary">
              Create task
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
