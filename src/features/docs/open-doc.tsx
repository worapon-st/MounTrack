import { useQuery } from "@tanstack/react-query";
import { Check, Ellipsis, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Doc } from "@/api";
import { AgentBar } from "@/features/agent/agent-bar";
import { DocSuggestions } from "@/features/agent/doc-suggestions";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { ErrorState, Loading } from "@/components/ui/state";
import { docQuery } from "@/features/data/queries";
import { docsAround } from "@/features/data/workspace";
import { MarkdownEditor } from "@/features/editor/markdown-editor";
import { Nearby } from "@/features/graph/nearby";
import { isFavourite, toggleFavourite } from "@/features/places/place-menu";
import { useShell } from "@/features/shell/shell-context";
import { InlineText } from "@/features/task/inline-text";
import { complain } from "@/features/task/use-changes";
import { cn } from "@/lib/cn";
import { DocHistory } from "./doc-history";
import { docMenu, NEW_TITLE, showDoc } from "./doc-menu";
import { DocTags } from "./doc-tags";
import { linkCount, LinkedFrom, useBacklinks } from "./linked-from";
import { unsavedDocs, useSaveDoc } from "./use-save-doc";

/** One doc: its text, and what links to it. */
export function OpenDoc({ doc }: { doc: Doc }) {
  const shell = useShell();
  const { workspace } = shell;
  const { id } = doc;
  const item = { kind: "doc", id } as const;
  const { data, error, refetch } = useQuery(docQuery(id));
  const links = useBacklinks(item);
  const save = useSaveDoc(id);
  const [refused, setRefused] = useState<string>();
  const [unsaved, setUnsaved] = useState(unsavedDocs.has(id));
  const title = useRef<HTMLTextAreaElement>(null);
  const [isNew] = useState(doc.title === NEW_TITLE);
  const starred = isFavourite(shell, item);
  const around = docsAround(workspace, id);

  useEffect(() => {
    if (isNew) title.current?.select();
  }, [isNew]);

  const linked = links && (
    <>
      <h2 className="pb-1.5 text-section">{linkCount(links.length)}</h2>
      {links.length > 0 ? (
        <LinkedFrom links={links} />
      ) : (
        <p className="text-muted-foreground">Type [[ in a task or another doc to link to this one.</p>
      )}
    </>
  );

  return (
    <>
      <main className="scroll-quiet @container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto rounded-xl border bg-background">
        <header className="sticky top-0 z-10 flex min-h-14 shrink-0 items-center justify-between gap-4 bg-background px-6">
          <nav aria-label="Around this doc" className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            {around.map((parent) => (
              <span key={parent.id} className="flex min-w-0 items-center gap-1.5">
                <button type="button" onClick={() => showDoc(shell, parent.id)} className="truncate rounded-sm hover:text-foreground">
                  {parent.title}
                </button>
                <span aria-hidden>/</span>
              </span>
            ))}
            {around.length > 0 && <span className="truncate text-foreground">{doc.title}</span>}
          </nav>
          <div className="flex shrink-0 items-center gap-1">
            <span role="status" className={cn("flex items-center gap-1.5 pr-1.5 text-meta text-muted-foreground", refused && "text-destructive")}>
              {!unsaved && <Check aria-hidden className="size-3.5" />}
              {refused ? "Not saved" : unsaved ? "Saving" : "Saved"}
            </span>
            <IconButton
              icon={Star}
              size="sm"
              label={starred ? "Remove from favourites" : "Add to favourites"}
              aria-pressed={starred}
              className={cn(starred && "[&_svg]:fill-progress [&_svg]:text-progress")}
              onClick={() => toggleFavourite(shell, item)}
            />
            <DocHistory id={id} />
            <Menu label={doc.title} items={docMenu(shell, doc)} trigger={<IconButton icon={Ellipsis} size="sm" label="More" />} />
          </div>
        </header>
        <article className="mx-auto w-full max-w-180 flex-1 px-9 pt-3 pb-16">
          <h1 className="sr-only">{doc.title}</h1>
          <InlineText
            ref={title}
            label="Title"
            value={doc.title}
            required="Give the doc a title."
            onSave={async (to) => {
              const reason = await shell.write({ kind: "editDoc", id, edits: [{ set: "title", to }] }).then(
                () => undefined,
                (failure: { message: string }) => failure.message,
              );
              return reason;
            }}
            className="text-doc font-semibold"
          />
          <div className="pt-1.5 pb-6">
            <DocTags doc={doc} />
          </div>
          {refused && (
            <p role="alert" className="mb-5 rounded-lg border px-4 py-2.5 text-destructive">
              {refused} Your text is still here. It is saved when you change it or leave it.
            </p>
          )}
          {data ? (
            <MarkdownEditor
              addBlock
              label="Text"
              placeholder="Write, or type / for a heading, a list or a table"
              value={unsavedDocs.get(id) ?? data.body}
              idle={600}
              onUnsaved={setUnsaved}
              onSave={async (body) => {
                const reason = await save(body);
                setRefused(reason);
                if (reason !== undefined && document.hidden) complain(reason);
                return reason;
              }}
            />
          ) : error ? (
            <ErrorState title="This doc did not load" message={error.message} onRetry={() => void refetch()} />
          ) : (
            <Loading label="Opening the doc" />
          )}
          {data && <DocSuggestions docId={id} />}
          <section className="mt-14 border-t pt-6 @min-[60rem]/docs:hidden">{linked}</section>
        </article>
        <AgentBar sticky placeholder="Rewrite, summarise or turn this into tasks" />
      </main>
      <aside
        aria-label="Links"
        className="scroll-quiet hidden w-64 shrink-0 overflow-y-auto rounded-xl border bg-background px-5 pt-4 pb-5 @min-[60rem]/docs:block"
      >
        {linked}
        <h2 className="pt-7 pb-2.5 text-section">Nearby</h2>
        <Nearby item={item} />
      </aside>
    </>
  );
}
