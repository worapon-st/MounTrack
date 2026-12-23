import { useEffect, useEffectEvent, useState } from "react";
import { toast } from "@/components/ui/toast";

type DraftOptions = {
  /** What is saved now. */
  value: string;
  /** Answers with the reason when the text is refused. */
  onSave: (text: string) => Promise<string | undefined>;
  clean?: (text: string) => string;
  /** Also saves after this many milliseconds without typing. */
  idle?: number;
  /** Text that was refused before, to try again. */
  unsaved?: string | undefined;
};

/** `from` is what was saved before, so an answer that brings something else replaces the draft. */
type Draft = { text: string; from: string; editing: boolean };

/**
 * Text while it is being written. It is saved on leaving the field, and when the
 * field goes away with the focus still in it. An answer never replaces what is
 * being typed, and text that was refused stays.
 */
export function useDraft({ value, onSave, clean = (text) => text, idle, unsaved }: DraftOptions) {
  const [draft, setDraft] = useState<Draft | null>(unsaved === undefined ? null : { text: unsaved, from: value, editing: false });
  const [refused, setRefused] = useState(unsaved === undefined ? undefined : "This text is not saved yet.");
  if (draft && !draft.editing && refused === undefined && value !== draft.from) setDraft(null);

  async function save(editing = false) {
    if (!draft) return;
    const text = clean(draft.text);
    if (text === value) {
      setRefused(undefined);
      setDraft(null);
      return;
    }
    setDraft({ text: editing ? draft.text : text, from: value, editing });
    const reason = await onSave(text);
    setRefused(reason);
    if (reason === undefined) setDraft((now) => (now && !now.editing && now.text === text ? null : now));
    return reason;
  }

  const saveWhileTyping = useEffectEvent(() => void save(true));
  const typed = draft?.editing ? draft.text : null;
  useEffect(() => {
    if (idle === undefined || typed === null) return;
    const timer = setTimeout(() => saveWhileTyping(), idle);
    return () => clearTimeout(timer);
  }, [typed, idle]);

  const saveOnLeaving = useEffectEvent(() => {
    if (!draft?.editing || clean(draft.text) === value) return;
    void onSave(clean(draft.text)).then((reason) => reason !== undefined && toast({ message: reason, tone: "error" }));
  });
  useEffect(() => () => saveOnLeaving(), []);

  return {
    text: draft?.text ?? value,
    refused,
    change: (text: string) => {
      setRefused(undefined);
      setDraft({ text, from: value, editing: true });
    },
    save,
    restore: () => {
      setRefused(undefined);
      setDraft(null);
    },
  };
}
