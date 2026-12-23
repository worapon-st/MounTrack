import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MessageSquare, StickyNote } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { AgentRun, AppError, Message } from "@/api";
import { AgentMark } from "@/components/agent/agent-mark";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, Loading } from "@/components/ui/state";
import { AskField } from "@/features/agent/ask-field";
import { setPanel } from "@/features/agent/panel-store";
import { ScopePicker } from "@/features/agent/scope-list";
import { messagesQuery, runsQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { dayOf, formatDue } from "@/lib/calendar";
import { useToday } from "@/lib/use-today";
import { AgentSide } from "./agent-side";
import { Composer } from "./composer";
import { Note } from "./note";
import { Request } from "./request";
import { firstShown, forgetWanted, useWantedNote } from "./show-note";

const STEP = 100;
const RUNS = 60;

const filters = [
  { value: "all", label: "Everything" },
  { value: "notes", label: "Notes" },
  { value: "agent", label: "Agent" },
] as const;
type Shown = (typeof filters)[number]["value"];

/** What I looked at and wrote to last, until the app closes. */
const memory: { shown: Shown; toAgent: boolean } = { shown: "all", toAgent: false };

type Entry = { at: string } & ({ note: Message } | { run: AgentRun });

/** Notes to myself and what I asked the agent, the newest at the bottom, where the next one is written. */
export function ChatPage() {
  const { write } = useShell();
  const [limit, setLimit] = useState(STEP);
  const [filter, setFilter] = useState(memory.shown);
  const [toAgent, setToAgent] = useState(memory.toAgent);
  const wanted = useWantedNote();
  // A note that something else asked for has to be there.
  const shown = wanted && filter === "agent" ? "all" : filter;
  Object.assign(memory, { shown: filter, toAgent });
  const { data, error, refetch } = useQuery({
    ...messagesQuery({ limit, tag: null, including: wanted?.id ?? null }),
    placeholderData: keepPreviousData,
  });
  const { data: runs, error: runsError, refetch: refetchRuns } = useQuery(runsQuery(null, RUNS));
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);

  // The conversation shows here, so the panel does not have to stay over it.
  useEffect(() => setPanel({ open: false }), []);

  // A note that something else asked for comes into view once it is loaded.
  useEffect(() => {
    if (!wanted || !data?.messages.some((note) => note.id === wanted.id) || !firstShown(wanted)) return;
    const row = scroller.current?.querySelector<HTMLElement>(`[data-note="${wanted.id}"]`);
    row?.scrollIntoView({ block: "center" });
    // Find gives the focus back to where it was as it closes, so this comes after.
    setTimeout(() => row?.focus({ preventScroll: true }));
  }, [wanted, data]);

  const entries = useMemo(() => {
    const notes = shown === "agent" ? [] : (data?.messages ?? []);
    // Older requests show together with the notes of their time.
    const from = shown === "all" && data?.earlier ? (notes[0]?.createdAt ?? "") : "";
    const asked = shown === "notes" ? [] : (runs ?? []).filter(({ createdAt }) => createdAt >= from);
    const all: Entry[] = [...notes.map((note) => ({ at: note.createdAt, note })), ...asked.map((run) => ({ at: run.createdAt, run }))];
    return all.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  }, [data, runs, shown]);

  async function send(body: string): Promise<string | undefined> {
    try {
      await write({ kind: "createMessage", body });
      scroller.current?.scrollTo({ top: 0 });
      return undefined;
    } catch (reason) {
      return (reason as AppError).message;
    }
  }

  const failed = shown === "agent" ? runsError : (error ?? (shown === "all" ? runsError : null));
  const loaded = shown === "agent" ? runs !== undefined : data !== undefined;
  const onUp = () => [...(scroller.current?.querySelectorAll<HTMLElement>("[data-note]") ?? [])].at(-1)?.focus();
  const target = (
    <Segmented
      label="Write to"
      value={toAgent ? "agent" : "note"}
      onValueChange={(next) => {
        setToAgent(next === "agent");
        if (next === "agent" && filter === "notes") setFilter("all");
        setTimeout(() => composer.current?.focus());
      }}
      options={writers}
      compact
      className="shrink-0"
    />
  );

  return (
    <div className="@container/chat flex min-w-0 flex-1 gap-2">
      <main className="flex min-w-0 flex-1 flex-col rounded-xl border bg-background">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-9 pt-5 pb-3">
          <h1 className="text-page">Chat</h1>
          <Segmented label="Show" value={shown} onValueChange={setFilter} options={filters} />
        </header>
        {/* Upside down, so it starts at the end and stays there when a note is added. */}
        <div ref={scroller} data-notes className="scroll-quiet flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-6">
          <div className="mx-auto my-auto w-full max-w-200 pb-4 has-[li]:mb-0">
            {failed && (
              <ErrorState
                title={shown === "agent" ? "Your requests could not be read" : "Your notes could not be read"}
                message={failed.message}
                onRetry={() => {
                  void refetch();
                  void refetchRuns();
                }}
              />
            )}
            {!loaded && !failed && <Loading label="Loading your notes" />}
            {loaded && !failed && entries.length === 0 && (
              <div className="px-3">
                {shown === "agent" ? (
                  <EmptyState icon={MessageSquare} title="Nothing asked yet">
                    Ask about your tasks, docs and notes, or have changes prepared. What you ask here and in any other view shows in this list.
                  </EmptyState>
                ) : (
                  <EmptyState icon={StickyNote} title="No notes yet">
                    Write down a thought before it is gone. A note can turn into a task later, and #tags put it with the tasks and docs it belongs to.
                  </EmptyState>
                )}
              </div>
            )}
            {entries.length > 0 && (
              <>
                {shown !== "agent" && data?.earlier && (
                  <div className="flex justify-center pb-2">
                    <Button variant="ghost" onClick={() => setLimit(Math.max(limit, data.messages.length) + STEP)}>
                      Show earlier notes
                    </Button>
                  </div>
                )}
                <Stream entries={entries} onPastEnd={() => composer.current?.focus()} />
              </>
            )}
          </div>
        </div>
        <div className="px-6 pb-5">
          <div className="mx-auto max-w-200">
            {toAgent ? (
              <AskField
                quiet
                autoFocus
                ref={composer}
                placeholder="Tell the agent what to do"
                className="rounded-2xl pl-3 shadow-float"
                onUp={onUp}
                onSent={() => scroller.current?.scrollTo({ top: 0 })}
              >
                <span className="@min-[60rem]/chat:hidden">
                  <ScopePicker />
                </span>
                {target}
              </AskField>
            ) : (
              <Composer
                ref={composer}
                autoFocus
                draft="note"
                label="Write a note to yourself"
                send="Keep this note"
                kept="Your note is still here."
                className="shadow-float"
                tools={target}
                onSend={(body) => {
                  if (wanted) forgetWanted();
                  if (filter === "agent") setFilter("all");
                  return send(body);
                }}
                onUp={onUp}
              />
            )}
          </div>
        </div>
      </main>
      <AgentSide />
    </div>
  );
}

const writers = [
  { value: "note", label: "Note to yourself", icon: StickyNote },
  { value: "agent", label: "Ask the agent", icon: AgentMark },
] as const;

function Stream({ entries, onPastEnd }: { entries: Entry[]; onPastEnd: () => void }) {
  const today = useToday();
  const [focused, setFocused] = useState<string | null>(null);
  const notes = entries.flatMap((entry) => ("note" in entry ? [entry.note] : []));
  const reachable = notes.some((note) => note.id === focused) ? focused : notes.at(-1)?.id;
  const days = Map.groupBy(entries, ({ at }) => dayOf(at));

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const { target, currentTarget, key } = event;
    if (!(target instanceof HTMLElement) || !target.dataset["note"] || event.ctrlKey || event.altKey) return;
    const by = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0;
    if (by === 0) return;
    event.preventDefault();
    const rows = [...currentTarget.querySelectorAll<HTMLElement>("[data-note]")];
    const next = rows[rows.indexOf(target) + by];
    if (next) next.focus();
    else if (by > 0) onPastEnd();
  }

  return (
    <div onKeyDown={onKeyDown}>
      {[...days].map(([day, own]) => (
        <section key={day} aria-label={formatDue(day, today)}>
          <h2 className="px-3 pt-5 pb-1.5 text-meta font-normal text-muted-foreground">{formatDue(day, today)}</h2>
          <ul>
            {own.map((entry) =>
              "note" in entry ? (
                <Note key={entry.note.id} note={entry.note} reachable={entry.note.id === reachable} onFocus={() => setFocused(entry.note.id)} />
              ) : (
                <Request key={entry.run.id} run={entry.run} />
              ),
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
