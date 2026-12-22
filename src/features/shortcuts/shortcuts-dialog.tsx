import { Dialog } from "@/components/ui/dialog";
import { Keys } from "@/components/ui/keys";
import type { AppCommand } from "./commands";
import { keyLabels } from "./shortcut";

export function ShortcutsDialog({ commands, onClose }: { commands: AppCommand[]; onClose: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose}>
      <ul className="px-5 pt-2 pb-4">
        {commands.map(
          ({ id, title, shortcut }) =>
            shortcut && (
              <li key={id} className="flex h-10 items-center justify-between border-b">
                {title}
                <Keys keys={keyLabels(shortcut)} />
              </li>
            ),
        )}
        <li className="flex h-10 items-center justify-between">
          Close what is on top
          <Keys keys={["Esc"]} />
        </li>
      </ul>
    </Dialog>
  );
}
