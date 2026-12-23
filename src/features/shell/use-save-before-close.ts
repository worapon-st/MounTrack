import { useEffect } from "react";
import { api } from "@/api";

/** A save that hangs must not keep the window open. */
const LONGEST = 3000;

/** Alt+F4 and the taskbar close the window while I may still be typing. That text is saved first. */
export function useSaveBeforeClose(settled: () => Promise<void>) {
  useEffect(
    () =>
      api.window.beforeClose(async () => {
        // A field saves when it loses the focus.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        await Promise.race([settled(), new Promise<void>((resolve) => setTimeout(resolve, LONGEST))]);
      }),
    [settled],
  );
}
