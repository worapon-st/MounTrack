import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { StickyNote } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { AppError, Message } from "@/api";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Loading } from "@/components/ui/state";
import { messagesQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { dayOf, formatDue } from "@/lib/calendar";
import { useToday } from "@/lib/use-today";
import { Composer } from "./composer";
import { Note } from "./note";
import { firstShown, forgetWanted, useWantedNote } from "./show-note";

const STEP = 100;

/** Notes to myself, the newest at the bottom, where the next one is written. */
export function ChatPage() {
  const { write } = useShell();
  const [limit, setLimit] = useState(STEP);
  const wanted = useWantedNote();
  const { data, error, refetch } = useQuery({
    ...messagesQuery({ limit, tag: null, including: wanted?.id ?? null }),
    placeholderData: keepPreviousData,
  });
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);

  // A note that something else asked for comes into view once it is loaded.
  useEffect(() => {
    if (!wanted || !data?.messages.some((note) => note.id === wanted.id) || !firstShown(wanted)) return;
    const row = scroller.current?.querySelector<HTMLElement>(`[data-note="${wanted.id}"]`);
    row?.scrollIntoView({ block: "center" });
    // Find gives the focus back to where it was as it closes, so this comes after.
    setTimeout(() => row?.focus({ preventScroll: true }));
  }, [wanted, data]);

  async function send(body: string): Promise<string | undefined> {
    try {
      await write({ kind: "createMessage", body });
      scroller.current?.scrollTo({ top: 0 });
      return undefined;
    } catch (reason) {
      return (reason as AppError).message;
    }
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col rounded-xl border bg-background">
      <h1 className="px-9 pt-6 pb-3 text-page">Chat</h1>
      {/* Upside down, so it starts at the end and stays there when a note is added. */}
      <div ref={scroller} data-notes className="scroll-quiet flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-6">
        <div className="mx-auto my-auto w-full max-w-200 pb-4 has-[li]:mb-0">
          {error && <ErrorState title="Your notes could not be read" message={error.message} onRetry={() => void refetch()} />}
          {!data && !error && <Loading label="Loading your notes" />}
          {data?.messages.length === 0 && (
            <div className="px-3">
              <EmptyState icon={StickyNote} title="No notes yet">
                Write down a thought before it is gone. A note can turn into a task later, and #tags put it with the tasks and docs it belongs to.
              </EmptyState>
            </div>
          )}
          {data && data.messages.length > 0 && (
            <>
              {data.earlier && (
                <div className="flex justify-center pb-2">
                  <Button variant="ghost" onClick={() => setLimit(Math.max(limit, data.messages.length) + STEP)}>
                    Show earlier notes
                  </Button>
                </div>
              )}
              <Stream notes={data.messages} onPastEnd={() => composer.current?.focus()} />
            </>
          )}
        </div>
      </div>
      <div className="px-6 pb-5">
        <div className="mx-auto max-w-200">
          <Composer
            ref={composer}
            autoFocus
            draft="note"
            label="Write a note to yourself"
            send="Keep this note"
            kept="Your note is still here."
            className="shadow-float"
            onSend={(body) => {
              if (wanted) forgetWanted();
              return send(body);
            }}
            onUp={() => [...(scroller.current?.querySelectorAll<HTMLElement>("[data-note]") ?? [])].at(-1)?.focus()}
          />
        </div>
      </div>
    </main>
  );
}

function Stream({ notes, onPastEnd }: { notes: Message[]; onPastEnd: () => void }) {
  const today = useToday();
  const [focused, setFocused] = useState<string | null>(null);
  const reachable = notes.some((note) => note.id === focused) ? focused : notes.at(-1)?.id;
  const days = Map.groupBy(notes, (note) => dayOf(note.createdAt));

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
            {own.map((note) => (
              <Note key={note.id} note={note} reachable={note.id === reachable} onFocus={() => setFocused(note.id)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
