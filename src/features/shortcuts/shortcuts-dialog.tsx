import { Fragment } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Keys } from "@/components/ui/keys";
import { commandGroups, type AppCommand } from "./commands";
import { keyLabels } from "./shortcut";

export function ShortcutsDialog({ commands, onClose }: { commands: AppCommand[]; onClose: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} className="top-[8vh] w-[min(54rem,calc(100vw-2rem))]">
      <div tabIndex={0} className="scroll-quiet mt-2 max-h-[74vh] gap-x-10 overflow-y-auto px-5 pb-4 -outline-offset-2 md:columns-2">
        {commandGroups.map((group) => {
          const listed = commands.filter((command) => command.group === group && command.shortcuts?.length);
          return (
            listed.length > 0 && (
              <Fragment key={group}>
                <h3 className="pt-3 pb-1 text-meta font-normal text-muted-foreground">{group}</h3>
                <ul>
                  {listed.map(({ id, title, shortcuts = [] }) => (
                    <li key={id} className="flex min-h-9 break-inside-avoid items-center justify-between gap-3 border-b py-1">
                      {title}
                      <span className="flex shrink-0 items-center gap-1.5 text-meta text-muted-foreground">
                        {shortcuts.map((shortcut, index) => (
                          <Fragment key={index}>
                            {index > 0 && "or"}
                            <Keys keys={keyLabels(shortcut)} />
                          </Fragment>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </Fragment>
            )
          );
        })}
      </div>
    </Dialog>
  );
}
