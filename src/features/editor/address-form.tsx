import { useState } from "react";
import { Button } from "@/components/ui/button";

type AddressFormProps = {
  initial: string;
  onSubmit: (address: string) => void;
  /** Only when there is a link to take away. */
  onRemove?: (() => void) | undefined;
  onClose: () => void;
};

/** Asks for a web address. */
export function AddressForm({ initial, onSubmit, onRemove, onClose }: AddressFormProps) {
  const [address, setAddress] = useState(initial);
  const [refused, setRefused] = useState(false);
  return (
    <form
      noValidate
      className="grid w-80 gap-1.5 p-2"
      onSubmit={(event) => {
        event.preventDefault();
        const url = toUrl(address);
        if (url) onSubmit(url);
        else setRefused(true);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="flex gap-2">
        <input
          autoFocus
          aria-label="Web address"
          aria-invalid={refused || undefined}
          placeholder="https://"
          value={address}
          onChange={(event) => {
            setAddress(event.target.value);
            setRefused(false);
          }}
          className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2.5 placeholder:text-muted-foreground"
        />
        <Button type="submit" size="sm" variant="primary">
          Link
        </Button>
        {onRemove && (
          <Button size="sm" onClick={onRemove}>
            Remove
          </Button>
        )}
      </div>
      {refused && (
        <p role="alert" className="px-1 text-meta text-destructive">
          That is not a web address. It starts with https://.
        </p>
      )}
    </form>
  );
}

/** Only addresses that a browser or a mail program opens. */
function toUrl(typed: string): string | null {
  const text = typed.trim();
  if (/^(https?:\/\/|mailto:)\S+$/i.test(text)) return text;
  return /^[^\s:]+\.[^\s:]+$/.test(text) ? `https://${text}` : null;
}
