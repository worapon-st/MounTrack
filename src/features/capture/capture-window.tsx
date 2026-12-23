import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/api";
import { ErrorState } from "@/components/ui/state";
import { structureQuery } from "@/features/data/queries";
import { buildWorkspace } from "@/features/data/workspace";
import { createWriter } from "@/features/data/writer";
import { applyTheme, settingsQuery } from "@/features/settings/use-settings";
import { CaptureBox } from "./capture-box";

const hide = () => void api.capture.hide();

/** What the global key opens over another program. The window around the field is see-through. */
export function CaptureWindow() {
  const client = useQueryClient();
  const [writer] = useState(() => createWriter(client));
  const { data: structure, error, refetch } = useQuery(structureQuery);
  const { data: settings } = useQuery(settingsQuery);
  // Only lists and tags matter here, so the tasks are not loaded.
  const workspace = useMemo(() => structure && buildWorkspace(structure, []), [structure]);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (settings) applyTheme(settings.theme);
  }, [settings]);

  // It stays hidden between two uses, and a list or the theme can be another one by now.
  useEffect(() => {
    const shown = () => {
      field.current?.focus();
      void client.invalidateQueries({ queryKey: structureQuery.queryKey });
      void client.invalidateQueries({ queryKey: settingsQuery.queryKey });
    };
    window.addEventListener("focus", shown);
    window.addEventListener("blur", hide);
    return () => {
      window.removeEventListener("focus", shown);
      window.removeEventListener("blur", hide);
    };
  }, [client]);

  return (
    <main
      className="h-full p-8"
      onKeyDown={(event) => {
        if (event.key === "Escape") hide();
      }}
      // Beside the field it looks like the program below, so a click there means to go back to it.
      onPointerDown={(event) => event.target === event.currentTarget && hide()}
    >
      <h1 className="sr-only">Capture</h1>
      {error && (
        <div className="rounded-xl border bg-popover p-5 shadow-float">
          <ErrorState title="Your data did not open" message={error.message} onRetry={() => void refetch()} />
        </div>
      )}
      {workspace && <CaptureBox ref={field} autoFocus workspace={workspace} write={writer.write} onCaptured={hide} />}
    </main>
  );
}
