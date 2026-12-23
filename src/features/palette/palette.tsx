import { Command } from "cmdk";
import { ListPlus, Plus } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Keys } from "@/components/ui/keys";
import type { AppCommand } from "@/features/shortcuts/commands";
import { keyLabels, type Shortcut } from "@/features/shortcuts/shortcut";
import { viewKeys } from "@/features/shortcuts/view-keys";
import { useShell } from "@/features/shell/shell-context";
import { TargetIcon } from "@/features/tabs/targets";
import { search } from "./search";

type PaletteProps = { commands: AppCommand[]; onClose: () => void };

const icon = "size-4 shrink-0 stroke-[1.75] text-muted-foreground";

/** Every action and every item, a few letters away. */
export function Palette({ commands, onClose }: PaletteProps) {
  const { workspace, open, setOverlay } = useShell();
  const [text, setText] = useState("");
  const typed = text.trim();
  const sections = useMemo(() => search(workspace, commands, text), [workspace, commands, text]);
  const choose = (run: () => void) => () => {
    onClose();
    run();
  };

  return (
    <Dialog title="Find" hideTitle onClose={onClose} className="w-[min(38rem,calc(100vw-2rem))] overflow-hidden">
      <Command label="Find" loop vimBindings={false} shouldFilter={false}>
        <Command.Input
          value={text}
          onValueChange={setText}
          placeholder="Find a task, a list or an action"
          className="h-13 w-full border-b bg-transparent px-4.5 text-body outline-none placeholder:text-muted-foreground"
        />
        <Command.List className="scroll-quiet max-h-[min(26rem,58vh)] overflow-y-auto p-2">
          {sections.map(
            ({ heading, entries }) =>
              entries.length > 0 && (
                <Group key={heading} heading={heading}>
                  {entries.map((entry) =>
                    entry.kind === "command" ? (
                      <Item
                        key={entry.command.id}
                        id={entry.command.id}
                        icon={<entry.command.icon aria-hidden className={icon} />}
                        title={entry.command.title}
                        shortcut={entry.command.shortcuts?.[0]}
                        onSelect={choose(entry.command.run)}
                      />
                    ) : (
                      <Item
                        key={entry.target.id}
                        id={entry.target.id}
                        icon={<TargetIcon target={entry.target} workspace={workspace} className="size-4 text-muted-foreground" />}
                        title={entry.title}
                        hint={entry.place}
                        onSelect={choose(() => open(entry.target))}
                      />
                    ),
                  )}
                </Group>
              ),
          )}
          {typed && (
            <Group heading="Create">
              {/* A task needs a list to go in. */}
              {workspace.structure.lists.length > 0 && (
                <Item
                  id="create-task"
                  icon={<ListPlus aria-hidden className={icon} />}
                  title={`Create task “${typed}”`}
                  onSelect={choose(() => setOverlay({ kind: "newTask", listId: viewKeys().newTaskList?.() ?? null, title: typed }))}
                />
              )}
              <Item
                id="create-space"
                icon={<Plus aria-hidden className={icon} />}
                title={`Create space “${typed}”`}
                onSelect={choose(() => setOverlay({ kind: "newSpace", name: typed }))}
              />
            </Group>
          )}
        </Command.List>
      </Command>
    </Dialog>
  );
}

function Group({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <Command.Group
      heading={heading}
      className="**:[[cmdk-group-heading]]:px-2.5 **:[[cmdk-group-heading]]:pt-2 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:text-meta **:[[cmdk-group-heading]]:text-muted-foreground"
    >
      {children}
    </Command.Group>
  );
}

type ItemProps = {
  id: string;
  icon: ReactNode;
  title: string;
  /** Where it is, because names repeat. */
  hint?: string;
  shortcut?: Shortcut | undefined;
  onSelect: () => void;
};

function Item({ id, icon, title, hint, shortcut, onSelect }: ItemProps) {
  return (
    <Command.Item
      value={id}
      onSelect={onSelect}
      className="flex h-9.5 items-center gap-3 rounded-md px-2.5 select-none data-[selected=true]:bg-accent"
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {hint && <span className="max-w-2/5 truncate text-meta text-muted-foreground">{hint}</span>}
      {shortcut && <Keys keys={keyLabels(shortcut)} />}
    </Command.Item>
  );
}
