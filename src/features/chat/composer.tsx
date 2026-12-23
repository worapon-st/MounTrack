import { ArrowUp } from "lucide-react";
import { useId, useState, type Ref } from "react";
import { IconButton } from "@/components/ui/icon-button";

type ComposerProps = {
  /** Answers with the reason when it is refused. */
  onSend: (body: string) => Promise<string | undefined>;
  /** Up, with nothing written, goes to the note above. */
  onUp: () => void;
  ref?: Ref<HTMLTextAreaElement>;
};

// What is half written stays when I look at another tab.
let left = "";

/** Enter keeps the note, and the field is ready for the next one. */
export function Composer({ onSend, onUp, ref }: ComposerProps) {
  const [text, setText] = useState(left);
  const [refused, setRefused] = useState<string>();
  const error = useId();
  const write = (next: string) => {
    left = next;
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
    if (left === "") write(body);
  }

  return (
    <form
      className="rounded-2xl border bg-popover p-2 pl-4.5 shadow-float transition-colors duration-150 focus-within:border-muted-foreground"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {refused && (
        <p id={error} role="alert" className="pt-1.5 pb-1 text-meta text-destructive">
          {refused} Your note is still here.
        </p>
      )}
      <div className="flex items-end gap-3">
        <textarea
          ref={ref}
          autoFocus
          rows={1}
          aria-label="Write a note to yourself"
          aria-invalid={refused ? true : undefined}
          aria-describedby={refused ? error : undefined}
          placeholder="Write a note to yourself"
          value={text}
          onChange={(event) => write(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send();
            } else if (event.key === "ArrowUp" && text === "") {
              event.preventDefault();
              onUp();
            }
          }}
          className="scroll-quiet field-sizing-content max-h-[40vh] min-w-0 flex-1 resize-none self-center bg-transparent py-1 text-body leading-[1.55] wrap-anywhere outline-none placeholder:text-muted-foreground"
        />
        <IconButton icon={ArrowUp} type="submit" variant="primary" label="Keep this note" keys={["Enter"]} aria-disabled={text.trim() === ""} className="aria-disabled:opacity-50" />
      </div>
    </form>
  );
}
