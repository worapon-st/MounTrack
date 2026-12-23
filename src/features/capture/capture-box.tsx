import { CalendarDays, CornerDownLeft, Hash, ListTodo, Repeat, StickyNote } from "lucide-react";
import { useId, useState, type ReactNode, type Ref } from "react";
import type { Action, AppError, Priority, RepeatRule } from "@/api";
import { AgentMark } from "@/components/agent/agent-mark";
import { AgentButton } from "@/components/agent/suggestion";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { PriorityIcon } from "@/components/ui/priority-icon";
import { Segmented } from "@/components/ui/segmented";
import type { Workspace } from "@/features/data/workspace";
import { TargetIcon } from "@/features/tabs/targets";
import { ChipPicker } from "@/features/tasks/chip";
import { DueLabel } from "@/features/tasks/due-label";
import { priorityNames } from "@/features/tasks/names";
import { ListOptions, PriorityOptions } from "@/features/tasks/options";
import { describeRule } from "@/lib/recurrence";
import { useToday } from "@/lib/use-today";
import { cn } from "@/lib/cn";
import { editsOf, read, type Reading } from "./read";

/** What I set myself. It wins over what is read, and stays until the text is kept. */
type Mine = {
  kind?: Reading["kind"] | "ask";
  due?: string | null;
  time?: string | null;
  priority?: Priority;
  repeat?: RepeatRule | null;
};

export type Captured = { kind: Reading["kind"]; id: string | null; title: string };

type CaptureBoxProps = {
  workspace: Workspace;
  write: (action: Action) => Promise<{ id: string | null }>;
  onCaptured: (what: Captured) => void;
  /** There is no list yet that a task could be in. Without this it is said below the field. */
  onNoList?: (title: string) => void;
  /** Gives the text to the agent. Answers with the reason when it is refused. Without this it is only for notes and tasks. */
  onAsk?: (text: string) => Promise<string | undefined>;
  /** What the agent can see and which model answers, while I write to it. */
  askTools?: ReactNode;
  autoFocus?: boolean;
  className?: string;
  ref?: Ref<HTMLTextAreaElement>;
};

const kinds = [
  { value: "note", label: "Note", icon: StickyNote },
  { value: "task", label: "Task", icon: ListTodo },
] as const;
const withAsk = [...kinds, { value: "ask", label: "Ask", icon: AgentMark }] as const;

// The list of the last task made here. The next one is often for the same place.
let lastList: string | null = null;
// What is half written stays when I look at another tab.
let left = "";

/** One field for a thought or a task. It shows what it read before anything is kept. */
export function CaptureBox({ workspace, write, onCaptured, onNoList, onAsk, askTools, autoFocus = false, className, ref }: CaptureBoxProps) {
  const today = useToday();
  const [text, setText] = useState(left);
  const [mine, setMine] = useState<Mine>({});
  const [chosenList, setList] = useState(lastList);
  const [refused, setRefused] = useState<string>();
  const ids = useId();

  const reading = read(text, today, {
    kind: mine.kind === "ask" ? "note" : (mine.kind ?? null),
    leave: [...(mine.due === null ? (["due"] as const) : []), ...(mine.priority === "none" ? (["priority"] as const) : [])],
  });
  const kind = mine.kind ?? reading.kind;
  const task = {
    ...reading,
    due: mine.due ?? reading.due,
    time: mine.time === undefined ? reading.time : mine.time,
    priority: mine.priority ?? reading.priority,
    repeat: mine.repeat === undefined ? reading.repeat : mine.repeat,
  };
  const list = workspace.list.get(chosenList ?? "") ?? workspace.structure.lists[0];
  const empty = text.trim() === "";
  // Changing one of its fields also says that it is a task, so it does not turn into a note by that.
  const change = (more: Mine) => setMine((now) => ({ ...now, kind, ...more }));
  const type = (next: string) => {
    left = next;
    setText(next);
  };

  async function ask() {
    type("");
    setRefused(undefined);
    const reason = await onAsk?.(text.trim());
    if (reason === undefined) return setMine({});
    setRefused(reason);
    if (left === "") type(text);
  }

  async function keep() {
    if (empty) return;
    if (kind === "ask") return ask();
    if (kind === "task" && !list) {
      if (onNoList) onNoList(task.title);
      else setRefused("A task needs a list. Make one in Workbench, or keep this as a note.");
      return;
    }
    const action: Action =
      kind === "note" || !list
        ? { kind: "createMessage", body: reading.body }
        : { kind: "createTask", listId: list.id, parentId: null, title: task.title, edits: editsOf(task) };
    type("");
    setMine({});
    setRefused(undefined);
    try {
      const { id } = await write(action);
      if (kind === "task") lastList = list?.id ?? null;
      onCaptured({ kind, id, title: kind === "task" ? task.title : reading.title });
    } catch (reason) {
      setRefused((reason as AppError).message);
      // Only if nothing new was typed since.
      if (left === "") {
        type(text);
        setMine(mine);
      }
    }
  }

  return (
    <form
      aria-label="Capture"
      className={cn("@container rounded-xl border bg-popover p-3 shadow-float transition-colors duration-150 focus-within:border-input", className)}
      onSubmit={(event) => {
        event.preventDefault();
        void keep();
      }}
    >
      <textarea
        ref={ref}
        autoFocus={autoFocus}
        rows={1}
        aria-label="Write a note or a task"
        aria-invalid={refused ? true : undefined}
        aria-describedby={refused ? `${ids}-refused` : `${ids}-read`}
        placeholder={kind === "ask" ? "Tell the agent what to do" : "Write a note or a task"}
        value={text}
        onChange={(event) => {
          type(event.target.value);
          setRefused(undefined);
          if (event.target.value === "" && kind !== "ask") setMine({});
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void keep();
          } else if (event.key === "Escape") event.currentTarget.blur();
        }}
        className="scroll-quiet field-sizing-content block max-h-[30vh] w-full resize-none bg-transparent px-2.5 pt-1.5 pb-3.5 text-section font-normal wrap-anywhere outline-none placeholder:text-muted-foreground"
      />
      {refused && (
        <p id={`${ids}-refused`} role="alert" className="px-2.5 pb-3 text-meta text-destructive">
          {refused} What you wrote is still here.
        </p>
      )}
      <div className="flex flex-wrap items-start gap-2">
        <Segmented label="Keep it as" value={kind} onValueChange={(value) => change({ kind: value })} options={onAsk ? withAsk : kinds} />
        {kind === "ask" ? (
          <div id={`${ids}-read`} className="flex h-8.5 min-w-0 flex-1 items-center gap-1">
            {askTools}
          </div>
        ) : empty ? (
          <p id={`${ids}-read`} className="min-w-0 flex-1 truncate px-1.5 leading-8.5 text-muted-foreground">
            Days, times, #tags and !high are read as you type
          </p>
        ) : (
          <div id={`${ids}-read`} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {kind === "task" && (
              <>
                <ChipPicker
                  label="Due date"
                  empty={!task.due}
                  picker={(close) => (
                    <DatePicker
                      label="Due date"
                      value={task.due}
                      time={task.time}
                      onChange={(due) => (change(due ? { due } : { due, time: null, repeat: null }), close())}
                      onTimeChange={(time) => change({ time, due: task.due })}
                    />
                  )}
                >
                  <CalendarDays aria-hidden />
                  {task.due ? <DueLabel date={task.due} time={task.time} today={today} closed={false} icon={false} /> : "Due date"}
                </ChipPicker>
                {task.due && task.repeat && (
                  <ChipPicker
                    label="Repeat"
                    picker={(close) => (
                      <div className="p-2">
                        <Button variant="ghost" autoFocus onClick={() => (change({ repeat: null, due: task.due }), close())}>
                          Only once
                        </Button>
                      </div>
                    )}
                  >
                    <Repeat aria-hidden />
                    {describeRule(task.repeat)}
                  </ChipPicker>
                )}
                <ChipPicker
                  label="Priority"
                  empty={!task.priority || task.priority === "none"}
                  picker={(close) => <PriorityOptions value={task.priority ?? "none"} onPick={(priority) => (change({ priority }), close())} />}
                >
                  <PriorityIcon priority={task.priority ?? "none"} />
                  {task.priority && task.priority !== "none" ? priorityNames[task.priority] : "Priority"}
                </ChipPicker>
                {list && (
                  <ChipPicker label="List" picker={(close) => <ListOptions workspace={workspace} value={list.id} onPick={(id) => (setList(id), close())} />}>
                    <TargetIcon target={{ kind: "list", id: list.id }} workspace={workspace} />
                    <span className="truncate">{list.name}</span>
                  </ChipPicker>
                )}
              </>
            )}
            {reading.tags.map((name) => (
              <span key={name} className="inline-flex min-h-8.5 max-w-full items-center gap-1.5 px-1.5">
                <Hash aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
                <span className="sr-only">Tag: </span>
                <span className="truncate">{name}</span>
              </span>
            ))}
          </div>
        )}
        {kind === "ask" ? (
          <AgentButton type="submit" aria-disabled={empty} className="ml-auto aria-disabled:opacity-50">
            Ask <CornerDownLeft />
          </AgentButton>
        ) : (
          <Button type="submit" variant="primary" aria-disabled={empty} className="ml-auto aria-disabled:opacity-50">
            {kind === "task" ? "Add task" : "Keep note"} <CornerDownLeft />
          </Button>
        )}
      </div>
    </form>
  );
}
