import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** A text field on one line. Something else has to name it. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-8.5 w-full rounded-md border border-input bg-background px-3 transition-colors duration-150 placeholder:text-muted-foreground hover:border-muted-foreground aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}

type FieldProps = ComponentProps<"input"> & { label: string; error?: string | undefined };

/** A labelled text field. Its error sits under it and is read aloud. */
export function Field({ label, error, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <Input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-meta text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
