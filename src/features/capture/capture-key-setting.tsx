import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type KeyboardEvent } from "react";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Keys } from "@/components/ui/keys";
import { captureKeyQuery } from "@/features/data/queries";
import { useShell } from "@/features/shell/shell-context";
import { keyCaps, readKeys } from "./capture-key";

/** The key that opens the capture window, and a way to choose another one. */
export function CaptureKeySetting() {
  const { settings, changeSettings } = useShell();
  const client = useQueryClient();
  const { data: problem } = useQuery(captureKeyQuery);
  const [held, setHeld] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: (to: string) => api.capture.changeKey(to),
    onSuccess: (_, captureKey) => {
      changeSettings({ captureKey });
      client.setQueryData(captureKeyQuery.queryKey, null);
      setHeld(null);
    },
  });
  const recording = held !== null;
  const { captureKey } = settings;
  const wrong = change.error?.message ?? (recording ? null : problem);

  function onKeyDown(event: KeyboardEvent) {
    if (!recording || event.key === "Tab") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") return stop();
    const { key, done } = readKeys(event.nativeEvent);
    setHeld(key);
    if (done) change.mutate(key);
  }
  function stop() {
    setHeld(null);
    change.reset();
  }

  return (
    <div className="grid gap-3">
      {wrong && (
        <p role="alert" className="rounded-lg border px-4 py-2.5 wrap-anywhere text-destructive">
          {wrong}
        </p>
      )}
      <div className="flex min-h-8.5 flex-wrap items-center gap-2.5">
        <span className="w-28 shrink-0 text-muted-foreground">Keys</span>
        <span className="min-w-0 flex-1">
          {recording ? (
            <span role="status">{held ? <Keys keys={keyCaps(held)} /> : "Press the new keys"}</span>
          ) : captureKey ? (
            <Keys keys={keyCaps(captureKey)} />
          ) : (
            "Turned off"
          )}
        </span>
        <Button
          onClick={() => (recording ? stop() : (change.reset(), setHeld("")))}
          onKeyDown={onKeyDown}
          onKeyUp={(event) => recording && event.preventDefault()}
          onBlur={() => recording && stop()}
        >
          {recording ? "Cancel" : captureKey ? "Change keys" : "Choose keys"}
        </Button>
        {captureKey && !recording && <Button onClick={() => change.mutate("")}>Turn off</Button>}
      </div>
      {recording && (
        <p className="max-w-150 text-meta text-muted-foreground">
          Hold two of Ctrl, Alt, Shift and Windows with one more key. If nothing happens here, another program already uses those keys.
        </p>
      )}
    </div>
  );
}
