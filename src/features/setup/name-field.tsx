import { useState } from "react";
import type { AppError, ItemRef } from "@/api";
import { useShell } from "@/features/shell/shell-context";
import { cn } from "@/lib/cn";

type NameFieldProps = { item: ItemRef; name: string; label: string; className?: string };

/** A name that is changed where it stands. Enter or leaving saves it, Escape keeps the old one. */
export function NameField({ item, name, label, className }: NameFieldProps) {
  const { write } = useShell();
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string>();

  async function save() {
    if (typed === null || typed.trim() === name) return setTyped(null);
    try {
      await write({ kind: "rename", item, name: typed });
      setTyped(null);
    } catch (reason) {
      setError((reason as AppError).message);
    }
  }

  return (
    <span className={cn("min-w-0 flex-1", className)}>
      <input
        aria-label={label}
        aria-invalid={error ? true : undefined}
        data-uses-escape={typed === null ? undefined : ""}
        value={typed ?? name}
        onChange={(event) => {
          setTyped(event.target.value);
          setError(undefined);
        }}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") void save();
          if (event.key !== "Escape" || typed === null) return;
          setTyped(null);
          setError(undefined);
        }}
        className="h-8.5 w-full truncate rounded-md border border-transparent bg-transparent px-2 transition-colors duration-150 hover:border-input aria-invalid:border-destructive"
      />
      {error && (
        <span role="alert" className="block px-2 text-meta text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
