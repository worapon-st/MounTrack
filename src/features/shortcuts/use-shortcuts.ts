import { useEffect, useEffectEvent } from "react";
import type { Overlay } from "@/features/shell/shell-context";
import type { AppCommand } from "./commands";
import { isComposing, isTyping, matches, usesKeyItself } from "./shortcut";

/** Runs the command whose key was pressed. An open dialog keeps its keys, so nothing typed there is lost. */
export function useShortcuts(commands: AppCommand[], overlay: Overlay | null) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (isComposing(event) || usesKeyItself(event)) return;
    const typing = isTyping(event.target);
    const command = commands.find(({ shortcuts }) =>
      shortcuts?.some((shortcut) => (shortcut.whileTyping || !typing) && matches(event, shortcut)),
    );
    if (!command) return;
    event.preventDefault();
    const closesFind = overlay?.kind === "palette" && command.id === "find";
    if (overlay === null || closesFind) command.run();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
