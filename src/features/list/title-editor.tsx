import { useEffect, useRef, useState } from "react";

type TitleEditorProps = {
  title: string;
  /** Gets the new title, or null to keep the old one. */
  onDone: (title: string | null) => void;
};

/** Changes a title in its row. Enter or leaving saves it, Escape keeps the old one. */
export function TitleEditor({ title, onDone }: TitleEditorProps) {
  const [text, setText] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => input.current?.select(), []);

  function finish(save: boolean) {
    // Closing the field also blurs it.
    if (finished.current) return;
    finished.current = true;
    const typed = text.trim();
    onDone(save && typed !== "" && typed !== title ? typed : null);
  }

  return (
    <input
      ref={input}
      autoFocus
      aria-label="Title"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
        event.preventDefault();
        event.stopPropagation();
        finish(event.key === "Enter");
      }}
      className="h-8 w-full min-w-0 rounded-sm border border-input bg-background px-2 text-foreground"
    />
  );
}
