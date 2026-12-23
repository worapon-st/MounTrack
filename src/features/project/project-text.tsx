import { useId, type ComponentProps } from "react";
import { TextArea } from "@/components/ui/text-area";
import { useDraft } from "@/features/task/use-draft";

type ProjectTextProps = Pick<ComponentProps<"textarea">, "className" | "placeholder"> & {
  label: string;
  value: string;
  /** Enter saves instead of starting a new line. */
  single?: boolean;
  /** Answers with the reason when the text is refused. */
  onSave: (text: string) => Promise<string | undefined>;
};

const oneLine = (text: string) => text.trim().replace(/\s+/g, " ");

/** Text of a project that is written where it stands. It saves itself, and Escape leaves it. */
export function ProjectText({ label, value, single = false, onSave, ...props }: ProjectTextProps) {
  const id = useId();
  const draft = useDraft({ value, onSave, idle: 1000, ...(single && { clean: oneLine }) });
  return (
    <div>
      <TextArea
        label={label}
        value={draft.text}
        aria-invalid={draft.refused ? true : undefined}
        aria-describedby={draft.refused ? id : undefined}
        onChange={(event) => draft.change(event.target.value)}
        onBlur={() => void draft.save()}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key !== "Escape" && !(single && event.key === "Enter")) return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
        {...props}
      />
      {draft.refused && (
        <p id={id} role="alert" className="pt-1.5 text-meta text-destructive">
          {draft.refused} Your text is still here. It is saved when you change it or leave the field.
        </p>
      )}
    </div>
  );
}
