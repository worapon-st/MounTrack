import { useId, useState, type ReactNode, type Ref } from "react";
import { SendButton } from "@/components/agent/suggestion";
import { cn } from "@/lib/cn";
import { useAgentSettings, useModel } from "./model-chip";
import { getPanel, setPanel, usePanel } from "./panel-store";
import { useAsk } from "./use-ask";

type AskFieldProps = {
  placeholder: string;
  /** What stands before the button that sends. */
  children?: ReactNode;
  before?: ReactNode;
  /** The tools go on a line of their own below the text. */
  stacked?: boolean;
  /** It stays where it is, because the answer shows elsewhere on the page. */
  quiet?: boolean;
  onSent?: () => void;
  /** Up, with nothing written, goes to what is above. */
  onUp?: () => void;
  autoFocus?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
  className?: string;
};

/** Where I tell the agent what to do. Enter sends it. */
export function AskField({ placeholder, children, before, stacked = false, quiet = false, onSent, onUp, autoFocus = false, className, ref }: AskFieldProps) {
  const { draft } = usePanel();
  const { name } = useModel();
  const settings = useAgentSettings();
  const ask = useAsk();
  const [refused, setRefused] = useState<string>();
  const error = useId();

  async function send() {
    const text = draft.trim();
    if (text === "") return;
    setPanel({ draft: "" });
    setRefused(undefined);
    const reason = await ask(text, { quiet });
    if (reason === undefined) return onSent?.();
    setRefused(reason);
    // Only if nothing new was typed since.
    if (getPanel().draft === "") setPanel({ draft: text });
  }

  return (
    <form
      className={cn("border bg-popover p-2 transition-colors duration-150 focus-within:border-muted-foreground", className)}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {refused && (
        <p id={error} role="alert" className="flex flex-wrap items-center gap-x-2 px-2 pb-1.5 text-meta text-destructive">
          {refused}
          {!name && (
            <button type="button" onClick={settings} className="rounded-sm text-foreground underline underline-offset-4">
              Open Settings
            </button>
          )}
        </p>
      )}
      <div className={cn("flex items-end gap-1.5", stacked && "flex-wrap")}>
        {before}
        <textarea
          ref={ref}
          autoFocus={autoFocus}
          rows={1}
          aria-label="Tell the agent what to do"
          aria-invalid={refused ? true : undefined}
          aria-describedby={refused ? error : undefined}
          placeholder={placeholder}
          value={draft}
          onChange={(event) => setPanel({ draft: event.target.value })}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowUp" && draft === "" && onUp) {
              event.preventDefault();
              onUp();
            }
            if (event.key !== "Enter" || event.shiftKey) return;
            event.preventDefault();
            void send();
          }}
          className={cn(
            "scroll-quiet field-sizing-content max-h-[30vh] min-w-0 flex-1 resize-none self-center bg-transparent px-2 py-1 text-body leading-[1.55] wrap-anywhere outline-none placeholder:text-muted-foreground",
            stacked && "basis-full",
          )}
        />
        <span className={cn("flex h-8.5 min-w-0 items-center gap-1", stacked && "flex-1 justify-between")}>{children}</span>
        <SendButton disabled={draft.trim() === ""} />
      </div>
    </form>
  );
}
