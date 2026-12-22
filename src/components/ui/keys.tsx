/** A keyboard shortcut, one cap per key. */
export function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex gap-1">
      {keys.map((key) => (
        <kbd
          key={key}
          className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm border bg-muted px-1.5 font-sans text-meta text-muted-foreground"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}
