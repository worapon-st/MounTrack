import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { api } from "@/api";
import { TooltipProvider } from "@/components/ui/tooltip";
import { applyTheme, settingsQuery } from "@/features/settings/use-settings";
import { CaptureWindow } from "@/features/capture/capture-window";
import { Shell } from "@/features/shell/shell";
import "@/styles/index.css";

// The data is on this computer. Without networkMode "always", queries would
// wait for an internet connection, and nothing changes behind our back to refetch.
const local = { networkMode: "always", retry: false } as const;
const client = new QueryClient({
  defaultOptions: {
    queries: { ...local, staleTime: Infinity, gcTime: Infinity, refetchOnWindowFocus: false },
    mutations: local,
  },
});

const isCapture = new URLSearchParams(location.search).get("window") === "capture";
if (isCapture) document.documentElement.dataset["window"] = "capture";

// The web view's own menu offers Reload and Print. Text fields keep theirs.
if (import.meta.env.PROD) {
  window.addEventListener("contextmenu", (event) => {
    if (!(event.target instanceof Element && event.target.closest("input, textarea, [contenteditable]"))) {
      event.preventDefault();
    }
  });
}

// The theme is set before the first paint, and the window appears after it.
void client
  .ensureQueryData(settingsQuery)
  .then(({ theme }) => applyTheme(theme))
  .catch(() => undefined)
  .finally(() => {
    const root = document.getElementById("root");
    if (!root) throw new Error("index.html has no #root.");
    createRoot(root).render(
      <StrictMode>
        <QueryClientProvider client={client}>
          <MotionConfig reducedMotion="user">
            <TooltipProvider delayDuration={400}>
              {isCapture ? <CaptureWindow /> : <Shell />}
            </TooltipProvider>
          </MotionConfig>
        </QueryClientProvider>
      </StrictMode>,
    );
    // The key shows the other window.
    if (!isCapture) requestAnimationFrame(() => requestAnimationFrame(() => void api.window.show()));
  });
