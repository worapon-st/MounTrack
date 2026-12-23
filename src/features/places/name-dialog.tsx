import { useState } from "react";
import type { AppError } from "@/api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/input";

type NameDialogProps = {
  title: string;
  /** What this kind of thing is for, when it is new to me. */
  about?: string;
  label?: string;
  placeholder?: string;
  initial?: string;
  action: string;
  /** Rejects with an `AppError`, which shows under the field. */
  onSubmit: (name: string) => Promise<unknown>;
  onClose: () => void;
};

/** Asks for one name. Enter saves it. */
export function NameDialog({ title, about, label = "Name", placeholder, initial = "", action, onSubmit, onClose }: NameDialogProps) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit() {
    if (pending) return;
    setPending(true);
    try {
      await onSubmit(name);
    } catch (reason) {
      setError((reason as AppError).message);
      setPending(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form
        noValidate
        className="grid gap-4 px-5 pt-1.5 pb-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {about && <p className="text-muted-foreground">{about}</p>}
        <Field
          label={label}
          autoComplete="off"
          placeholder={placeholder}
          value={name}
          error={error}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
        />
        <div className="flex justify-end gap-2.5">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
