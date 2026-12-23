import { ArrowUp } from "lucide-react";
import { useId, useState, type ReactNode, type Ref } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/cn";

type ComposerProps = {
  /** Answers with the reason when it is refused. */
  onSend: (body: string) => Promise<string | undefined>;
  /** Up, with nothing written, goes to what is above. */
  onUp?: () => void;
  /** What is asked for. It has the focus from the start when that is all the page is for. */
  label: string;
  autoFocus?: boolean;
  /** The name of the button. */
  send: string;
  /** Said after the reason when it is refused. */
  kept: string;
  /** What this is a draft of. */
  draft: string;
  /** Goes before the button that sends. */
  tools?: ReactNode;
  className?: string;
  ref?: Ref<HTMLTextAreaElement>;
};

// What is half written stays when I look at another tab.
const drafts = new Map<string, string>();

/** For a note or a comment. Enter keeps it, and the field is ready for the next one. */
export function Composer({ onSend, onUp, label, autoFocus = false, send: sendLabel, kept, draft, tools, className, ref }: ComposerProps) {
  const [text, setText] = useState(drafts.get(draft) ?? "");
  const [refused, setRefused] = useState<string>();
  const error = useId();
  const write = (next: string) => {
    if (next === "") drafts.delete(draft);
    else drafts.set(draft, next);
    setText(next);
  };

  async function send() {
    const body = text.trim();
    if (body === "") return;
    write("");
    setRefused(undefined);
    const reason = await onSend(body);
    if (reason === undefined) return;
    setRefused(reason);
    // Only if nothing new was typed since.
    if (!drafts.has(draft)) write(body);
  }

  return (
    <form
      className={cn("rounded-2xl border bg-popover p-2 pl-4.5 transition-colors duration-150 focus-within:border-muted-foreground", className)}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {refused && (
        <p id={error} role="alert" className="pt-1.5 pb-1 text-meta text-destructive">
          {refused} {kept}
        </p>
      )}
      <div className="flex items-end gap-3">
        <textarea
          ref={ref}
          autoFocus={autoFocus}
          rows={1}
          aria-label={label}
          aria-invalid={refused ? true : undefined}
          aria-describedby={refused ? error : undefined}
          placeholder={label}
          value={text}
          onChange={(event) => write(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send();
            } else if (event.key === "ArrowUp" && text === "" && onUp) {
              event.preventDefault();
              onUp();
            }
          }}
          className="scroll-quiet field-sizing-content max-h-[40vh] min-w-0 flex-1 resize-none self-center bg-transparent py-1 text-body leading-[1.55] wrap-anywhere outline-none placeholder:text-muted-foreground"
        />
        {tools}
        <IconButton icon={ArrowUp} type="submit" variant="primary" label={sendLabel} keys={["Enter"]} aria-disabled={text.trim() === ""} className="aria-disabled:opacity-50" />
      </div>
    </form>
  );
}
