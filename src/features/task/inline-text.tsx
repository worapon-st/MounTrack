import { useId, useRef, type ComponentProps, type KeyboardEvent } from "react";
import { TextArea } from "@/components/ui/text-area";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { useDraft } from "./use-draft";

type InlineTextProps = Pick<ComponentProps<"textarea">, "className" | "ref"> & {
  label: string;
  value: string;
  /** Answers with the reason when the text is refused. It shows under the field. */
  onSave: (text: string) => Promise<string | undefined>;
  /** What to say when it is left empty. The old text then comes back. */
  required: string;
  /** On Enter. Without this the field just saves and lets go of the focus. */
  onEnter?: (field: HTMLTextAreaElement) => void;
  /** Backspace in a field that is empty. */
  onRemove?: (field: HTMLTextAreaElement) => void;
};

const oneLine = (text: string) => text.trim().replace(/\s+/g, " ");

/** One line of text that is edited where it stands, and wraps when it is long. Enter saves, Escape takes it back. */
export function InlineText({ label, value, onSave, required, onEnter, onRemove, className, ref }: InlineTextProps) {
  const id = useId();
  const draft = useDraft({ value, onSave, clean: oneLine });
  const restoring = useRef(false);

  function leave() {
    if (restoring.current) draft.restore();
    else if (oneLine(draft.text) === "") {
      draft.restore();
      toast({ message: required, tone: "error" });
    } else void draft.save();
    restoring.current = false;
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return;
    const field = event.currentTarget;
    if (event.key === "Backspace" && onRemove && field.value === "") {
      event.preventDefault();
      restoring.current = true;
      onRemove(field);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (onEnter) onEnter(field);
      else field.blur();
    } else if (event.key === "Escape") {
      // The panel around it closes on the next one.
      event.preventDefault();
      restoring.current = true;
      field.blur();
    }
  }

  return (
    <div className="min-w-0 flex-1">
      <TextArea
        ref={ref}
        label={label}
        value={draft.text}
        aria-invalid={draft.refused ? true : undefined}
        aria-describedby={draft.refused ? id : undefined}
        onChange={(event) => draft.change(event.target.value.replace(/[\r\n]+/g, " "))}
        onBlur={leave}
        onKeyDown={onKeyDown}
        className={cn("block text-ui", className)}
      />
      {draft.refused && (
        <p id={id} role="alert" className="pt-1 text-meta text-destructive">
          {draft.refused}
        </p>
      )}
    </div>
  );
}
