import { Plus } from "lucide-react";
import { useId, useState, type Ref } from "react";

type AddLineProps = {
  /** What it adds, such as “Add a subtask”. */
  label: string;
  /** Answers with the reason when it is refused. */
  onAdd: (text: string) => Promise<string | undefined>;
  autoFocus?: boolean;
  ref?: Ref<HTMLInputElement>;
};

/** The last line of a list. Enter adds what was typed and waits for the next. */
export function AddLine({ label, onAdd, autoFocus, ref }: AddLineProps) {
  const [text, setText] = useState("");
  const [refused, setRefused] = useState<string>();
  const id = useId();

  async function add() {
    if (text.trim() === "") return;
    setText("");
    const reason = await onAdd(text);
    if (reason === undefined) return;
    setRefused(reason);
    // Only if nothing new was typed since.
    setText((now) => now || text);
  }

  return (
    <div className="group/add">
      <div className="flex min-h-11 items-center gap-2.75 rounded-md px-2.25 text-muted-foreground transition-colors duration-150 focus-within:text-foreground hover:bg-muted">
        <Plus aria-hidden className="size-4.5 shrink-0 stroke-[1.75]" />
        <input
          ref={ref}
          // It appears because I asked for it.
          autoFocus={autoFocus}
          aria-label={label}
          aria-invalid={refused ? true : undefined}
          aria-describedby={refused ? id : undefined}
          autoComplete="off"
          placeholder={label}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setRefused(undefined);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" && !event.ctrlKey) {
              event.preventDefault();
              void add();
            } else if (event.key === "Escape") {
              event.preventDefault();
              setText("");
              setRefused(undefined);
              event.currentTarget.blur();
            }
          }}
          className="h-8 min-w-0 flex-1 rounded-sm bg-transparent text-foreground outline-offset-4 placeholder:text-muted-foreground"
        />
      </div>
      {refused && (
        <p id={id} role="alert" className="px-2.25 pb-1 text-meta text-destructive">
          {refused}
        </p>
      )}
    </div>
  );
}
