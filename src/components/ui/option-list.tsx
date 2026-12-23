import { Command } from "cmdk";
import { Check, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { rank } from "@/features/palette/rank";

type Option<T extends string> = { value: T; label: string; icon?: ReactNode };

type OptionListProps<T extends string> = {
  /** Names the list and its search field for screen readers. */
  label: string;
  options: readonly Option<T>[];
  selected: readonly T[];
  onSelect: (value: T) => void;
  placeholder: string;
  /** Offers to create what was typed when no option has that name. */
  onCreate?: (text: string) => void;
  /** More than one can be on, so the list empties the search and waits for the next choice. */
  multiple?: boolean;
  emptyText?: string;
};

const row =
  "flex min-h-8.5 items-center gap-2.5 rounded-md px-2.5 py-1 select-none data-[selected=true]:bg-accent [&_svg]:size-4 [&_svg]:shrink-0";
/** cmdk mixes this with option values, so it must not look like one. */
const createId = "create:typed";

/** Type to narrow it down, arrows to move, Enter to choose. Goes inside a Popover or a Dialog. */
export function OptionList<T extends string>(props: OptionListProps<T>) {
  const { label, options, selected, onSelect, placeholder, onCreate, multiple = false, emptyText = "Nothing matches." } = props;
  const [search, setSearch] = useState("");
  const typed = search.trim().replace(/\s+/g, " ");
  const taken = options.some((option) => option.label.toLocaleLowerCase() === typed.toLocaleLowerCase());
  const canCreate = onCreate !== undefined && typed !== "" && !taken;
  const after = () => {
    if (multiple) setSearch("");
  };

  return (
    <Command
      label={label}
      loop
      vimBindings={false}
      defaultValue={selected[0] ?? options[0]?.value ?? ""}
      filter={(_, query, keywords) => rank(keywords?.join(" ") ?? "", query)}
      className="w-64 max-w-full"
    >
      <Command.Input
        autoFocus
        value={search}
        onValueChange={setSearch}
        placeholder={placeholder}
        className="h-10 w-full border-b bg-transparent px-3.5 outline-none placeholder:text-muted-foreground"
      />
      <Command.List aria-multiselectable={multiple || undefined} className="scroll-quiet max-h-70 overflow-y-auto p-1.5">
        {!canCreate && <Command.Empty className="px-2.5 py-2 text-muted-foreground">{emptyText}</Command.Empty>}
        <Command.Group>
          {options.map(({ value, label: name, icon }) => {
            const on = selected.includes(value);
            return (
              <Command.Item
                key={value}
                value={value}
                keywords={[name]}
                aria-checked={on}
                onSelect={() => {
                  onSelect(value);
                  after();
                }}
                className={row}
              >
                {icon}
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                {on && <Check aria-hidden className="stroke-2" />}
              </Command.Item>
            );
          })}
        </Command.Group>
        {canCreate && (
          <Command.Group forceMount>
            <Command.Item
              forceMount
              value={createId}
              onSelect={() => {
                onCreate(typed);
                after();
              }}
              className={row}
            >
              <Plus aria-hidden className="stroke-[1.75] text-muted-foreground" />
              <span className="min-w-0 flex-1 wrap-anywhere">Create “{typed}”</span>
            </Command.Item>
          </Command.Group>
        )}
      </Command.List>
    </Command>
  );
}
