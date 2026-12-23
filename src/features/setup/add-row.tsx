import { useState, type ReactNode } from "react";
import type { AppError } from "@/api";
import { Button } from "@/components/ui/button";

type AddRowProps = {
  label: string;
  placeholder: string;
  /** What else it needs, such as a type. */
  children?: ReactNode;
  onAdd: (name: string) => Promise<unknown>;
};

/** Adds one thing by name and is ready for the next. */
export function AddRow({ label, placeholder, children, onAdd }: AddRowProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();

  async function add() {
    try {
      await onAdd(name);
      setName("");
    } catch (reason) {
      setError((reason as AppError).message);
    }
  }

  return (
    <form
      noValidate
      className="grid gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label={label}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
          className="h-8.5 min-w-0 flex-1 rounded-md border border-input bg-background px-3 transition-colors duration-150 placeholder:text-muted-foreground hover:border-muted-foreground aria-invalid:border-destructive"
        />
        {children}
        <Button type="submit">Add</Button>
      </div>
      {error && (
        <p role="alert" className="text-meta text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
