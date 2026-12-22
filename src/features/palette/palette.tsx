import { Command } from "cmdk";
import { Layers, Plus, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { Space } from "@/api";
import { Dialog } from "@/components/ui/dialog";
import { Keys } from "@/components/ui/keys";
import type { AppCommand } from "@/features/shortcuts/commands";
import { keyLabels, type Shortcut } from "@/features/shortcuts/shortcut";
import { rank } from "./rank";

type PaletteProps = {
  commands: AppCommand[];
  spaces: Space[];
  onOpenSpace: (id: string) => void;
  onCreateSpace: (name: string) => void;
  onClose: () => void;
};

const groups = ["Create", "Go to", "View"] as const;

export function Palette({ commands, spaces, onOpenSpace, onCreateSpace, onClose }: PaletteProps) {
  const [search, setSearch] = useState("");
  const typed = search.trim();
  const choose = (run: () => void) => () => {
    onClose();
    run();
  };

  return (
    <Dialog title="Find" hideTitle onClose={onClose} className="w-[min(36rem,calc(100vw-2rem))] overflow-hidden">
      <Command
        label="Find"
        loop
        vimBindings={false}
        filter={(_, query, keywords) => rank(keywords?.join(" ") ?? "", query)}
      >
        <Command.Input
          value={search}
          onValueChange={setSearch}
          placeholder="Find a page, a space or an action"
          className="h-13 w-full border-b bg-transparent px-4.5 text-body outline-none placeholder:text-muted-foreground"
        />
        <Command.List className="scroll-quiet max-h-[min(24rem,56vh)] overflow-y-auto p-2">
          {groups.map((group) => (
            <Group key={group} heading={group}>
              {commands
                .filter((command) => command.group === group && command.id !== "find")
                .map(({ id, icon, title, shortcut, run }) => (
                  <Item key={id} id={id} icon={icon} title={title} shortcut={shortcut} onSelect={choose(run)} />
                ))}
            </Group>
          ))}
          {spaces.length > 0 && (
            <Group heading="Spaces">
              {spaces.map((space) => (
                <Item
                  key={space.id}
                  id={space.id}
                  icon={Layers}
                  title={space.name}
                  onSelect={choose(() => onOpenSpace(space.id))}
                />
              ))}
            </Group>
          )}
          {typed && (
            <Command.Group forceMount>
              <Item
                forceMount
                id="create-typed"
                icon={Plus}
                title={`Create space “${typed}”`}
                onSelect={choose(() => onCreateSpace(typed))}
              />
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </Dialog>
  );
}

function Group({ heading, children }: { heading: string; children: React.ReactNode }) {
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
  icon: LucideIcon;
  title: string;
  shortcut?: Shortcut | undefined;
  forceMount?: boolean;
  onSelect: () => void;
};

function Item({ id, icon: Icon, title, shortcut, forceMount, onSelect }: ItemProps) {
  return (
    <Command.Item
      value={id}
      keywords={[title]}
      onSelect={onSelect}
      {...(forceMount && { forceMount })}
      className="flex h-9.5 items-center gap-3 rounded-md px-2.5 select-none data-[selected=true]:bg-accent"
    >
      <Icon aria-hidden className="size-4 shrink-0 stroke-[1.75] text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {shortcut && <Keys keys={keyLabels(shortcut)} />}
    </Command.Item>
  );
}
