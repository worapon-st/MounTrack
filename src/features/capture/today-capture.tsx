import { useEffect, useRef } from "react";
import { ModelChip } from "@/features/agent/model-chip";
import { ScopePicker } from "@/features/agent/scope-list";
import { useAsk } from "@/features/agent/use-ask";
import { toast } from "@/components/ui/toast";
import { showNote } from "@/features/chat/show-note";
import { useShell, type Shell } from "@/features/shell/shell-context";
import { CaptureBox } from "./capture-box";

let wanted = false;
let focusNow: (() => void) | null = null;

/** Goes to the field on Today, from anywhere in the app. */
export function goToCapture({ open }: Pick<Shell, "open">) {
  wanted = true;
  open({ kind: "today" });
  // Find gives the focus back to where it was as it closes, so this comes after.
  setTimeout(() => focusNow?.());
}

export function TodayCapture() {
  const shell = useShell();
  const { workspace, write, open, setOverlay } = shell;
  const ask = useAsk();
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    focusNow = () => {
      if (!wanted) return;
      wanted = false;
      field.current?.focus();
    };
    focusNow();
    return () => void (focusNow = null);
  }, []);

  return (
    <CaptureBox
      ref={field}
      workspace={workspace}
      write={write}
      className="mb-8 max-w-300"
      onAsk={ask}
      askTools={
        <>
          <ScopePicker />
          <ModelChip className="@max-xl:hidden" />
        </>
      }
      onNoList={(title) => setOverlay({ kind: "newTask", listId: null, title })}
      onCaptured={({ kind, id, title }) => {
        if (!id) return;
        toast(
          kind === "task"
            ? { message: `Created “${title}”.`, action: { label: "Open", onSelect: () => open({ kind: "task", id }) } }
            : { message: "Kept the note in Chat.", action: { label: "Open", onSelect: () => showNote(shell, id) } },
        );
      }}
    />
  );
}
