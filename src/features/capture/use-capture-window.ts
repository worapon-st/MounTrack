import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "@/api";
import { toast } from "@/components/ui/toast";
import { captureKeyQuery } from "@/features/data/queries";
import type { Writer } from "@/features/data/writer";
import type { Shell } from "@/features/shell/shell-context";

/** Turns the global key on, says when another program has it, and shows what was captured with it. */
export function useCaptureWindow(hear: Writer["hear"], open: Shell["open"]) {
  const { data: problem } = useQuery(captureKeyQuery);
  useEffect(() => api.capture.onWritten(hear), [hear]);
  useEffect(() => {
    if (problem) toast({ message: problem, tone: "error", action: { label: "Open Settings", onSelect: () => open({ kind: "settings" }) } });
    // Said once, not each time the window draws itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem]);
}
