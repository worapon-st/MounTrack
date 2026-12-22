import { useState } from "react";
import type { Space } from "@/api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/input";
import { useCreateSpace } from "./use-spaces";

type NewSpaceDialogProps = { initialName: string; onCreated: (space: Space) => void; onClose: () => void };

export function NewSpaceDialog({ initialName, onCreated, onClose }: NewSpaceDialogProps) {
  const [name, setName] = useState(initialName);
  const create = useCreateSpace();

  return (
    <Dialog title="New space" onClose={onClose}>
      <form
        noValidate
        className="grid gap-4 px-5 pt-1.5 pb-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!create.isPending) create.mutate(name, { onSuccess: onCreated });
        }}
      >
        <p className="text-muted-foreground">A space holds the folders, lists and tasks of one part of your life.</p>
        <Field
          label="Name"
          autoComplete="off"
          maxLength={200}
          placeholder="Personal"
          value={name}
          error={create.error?.message}
          onChange={(event) => {
            setName(event.target.value);
            if (create.error) create.reset();
          }}
        />
        <div className="flex justify-end gap-2.5">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            Create space
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
