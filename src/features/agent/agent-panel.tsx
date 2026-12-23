import { useQuery } from "@tanstack/react-query";
import { History, Maximize2, MessageSquareOff, Minimize2, Minus, Plus, Trash2, X } from "lucide-react";
import type { AiConversation } from "@/api";
import { AgentMark } from "@/components/agent/agent-mark";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { ErrorState, Loading } from "@/components/ui/state";
import { toast } from "@/components/ui/toast";
import { conversationsQuery, runsQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { cn } from "@/lib/cn";
import { useAgent } from "./agent-context";
import { AskField } from "./ask-field";
import { useHere } from "./here";
import { CloudNotice, ModelChip } from "./model-chip";
import { closePanel, newConversation, openAgent, setPanel, usePanel } from "./panel-store";
import { RunView } from "./run-view";
import { ScopePicker } from "./scope-list";

const MOST = 50;

/** A conversation with the agent, over the bottom right of any view. */
export function AgentPanel() {
  const { open, large, conversation } = usePanel();
  const { running } = useAgent();
  const { item } = useHere();
  if (!open) return null;
  return (
    // It has no width of its own, so it floats over the view and leaves a panel beside it free.
    <div className={cn("z-30", large ? "fixed right-6 bottom-6 h-[calc(100%-5.5rem)] w-190 max-w-[calc(100vw-3rem)]" : "relative order-1 -ml-2 w-0")}>
      <section
        data-agent-panel
        aria-label="Agent"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.defaultPrevented) return;
          event.preventDefault();
          event.stopPropagation();
          setPanel({ open: false });
        }}
        className={cn(
          "flex animate-pop flex-col overflow-hidden rounded-xl border bg-popover shadow-float",
          large ? "size-full" : "absolute right-4 bottom-4 h-160 max-h-[calc(100%-2rem)] w-101",
        )}
      >
        <header className="flex h-13 shrink-0 items-center gap-1 border-b pr-2.5 pl-4">
          <AgentMark working={running !== null} />
          <h2 className="ml-1.5 text-section">Agent</h2>
          <ModelChip className="ml-1" />
          <span className="ml-auto flex shrink-0">
            <Conversations />
            <IconButton icon={Minus} size="sm" label="Minimise" keys={["Esc"]} onClick={() => setPanel({ open: false })} />
            <IconButton icon={large ? Minimize2 : Maximize2} size="sm" label={large ? "Make it smaller" : "Make it larger"} onClick={() => setPanel({ large: !large })} />
            <IconButton icon={X} size="sm" label="Close" onClick={closePanel} />
          </span>
        </header>
        <CloudNotice className="border-b px-4 py-2" />
        {conversation ? <Conversation key={conversation} id={conversation} /> : <Start />}
        <div className="px-3 pt-1 pb-3">
          <AskField stacked placeholder={conversation ? "Tell the agent what to do next" : item?.kind === "doc" ? "Rewrite, summarise or turn this into tasks" : "Tell the agent what to do"} className="rounded-xl bg-background">
            <ScopePicker />
          </AskField>
        </div>
      </section>
    </div>
  );
}

function Start() {
  return (
    <div className="scroll-quiet grid min-h-0 flex-1 content-end gap-1.5 overflow-y-auto px-4 pt-4 pb-3">
      <p className="font-medium">Ask about your work, or have it prepared.</p>
      <p className="text-muted-foreground">
        It reads only what the eye below shows. What it wants to change appears in blue in its place, and nothing changes until you approve it.
      </p>
    </div>
  );
}

function Conversation({ id }: { id: string }) {
  const { data: runs, error, refetch } = useQuery(runsQuery(id, MOST));
  const { plain } = usePanel();
  if (error) {
    return (
      <div className="min-h-0 flex-1 p-4">
        <ErrorState title="The conversation did not load" message={error.message} onRetry={() => void refetch()} />
      </div>
    );
  }
  return (
    // Upside down, so it starts at the end and stays there while an answer is written.
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-4">
      <div className="my-auto grid w-full grid-cols-1 gap-5 py-4 has-[[data-run]]:mb-0">
        {!runs && <Loading label="Opening the conversation" />}
        {plain && (
          <p className="flex items-start gap-2 text-meta text-muted-foreground">
            <MessageSquareOff aria-hidden className="mt-0.5 size-3.5 shrink-0 stroke-[1.75]" />
            Chat without tools. It sees only what you write here.
          </p>
        )}
        {runs?.map((run) => (
          <article key={run.id} data-run={run.id} aria-label={run.request} className="grid grid-cols-1 gap-3">
            <p className="ml-auto max-w-[85%] rounded-lg bg-accent px-3.5 py-2 text-body whitespace-pre-line wrap-anywhere">{run.request}</p>
            <RunView run={run} />
          </article>
        ))}
      </div>
    </div>
  );
}

/** Earlier conversations, and a new one. */
function Conversations() {
  const { run, undo } = useShell();
  const { data: all = [] } = useQuery(conversationsQuery);
  const { conversation } = usePanel();
  const current = all.find(({ id }) => id === conversation);

  const show = ({ id, plain, scope }: AiConversation) => openAgent({ conversation: id, plain, scope });
  const items: MenuItem[] = [
    { label: "New conversation", icon: Plus, onSelect: () => openAgent({ conversation: null, scope: null, plain: false }) },
    ...(all.length > 0 ? (["separator"] as const) : []),
    ...all.slice(0, 10).map((one) => ({ label: one.title, onSelect: () => show(one) })),
    ...(current
      ? ([
          "separator",
          {
            label: "Move this one to Trash",
            icon: Trash2,
            destructive: true,
            onSelect: () => {
              run({ kind: "delete", items: [{ kind: "conversation", id: current.id }] });
              newConversation();
              toast({ message: "Moved the conversation to the Trash.", action: { label: "Undo", onSelect: undo } });
            },
          },
        ] satisfies MenuItem[])
      : []),
  ];
  return <Menu label="Conversations" items={items} trigger={<IconButton icon={History} size="sm" label="Conversations" />} />;
}
