import { ChevronRight, type LucideIcon } from "lucide-react";
import { ContextMenu as RadixContext, DropdownMenu as RadixDropdown } from "radix-ui";
import { useRef, type ReactElement } from "react";
import { cn } from "@/lib/cn";
import { Keys } from "./keys";

type Entry = { label: string; icon?: LucideIcon; disabled?: boolean };
export type MenuItem =
  | (Entry & { keys?: string[]; destructive?: boolean; onSelect: () => void; items?: never })
  | (Entry & { items: MenuItem[] })
  | "separator";

/** Both kinds of menu are made of the same parts. */
type Parts = Pick<typeof RadixDropdown, "Item" | "Separator" | "Sub" | "SubTrigger" | "SubContent" | "Portal">;

const panel =
  "scroll-quiet z-50 min-w-48 max-w-80 animate-pop overflow-y-auto rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-float";
const row =
  "flex h-8.5 items-center gap-2.5 rounded-md px-2.5 outline-none select-none data-disabled:opacity-50 data-highlighted:bg-accent [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]";

/** The button that opens it goes in `trigger`. Arrows move, Enter chooses and typing jumps to a name. */
export function Menu({ trigger, items, label, align = "end" }: { trigger: ReactElement; items: MenuItem[]; label: string; align?: "start" | "end" }) {
  const { choose, onCloseAutoFocus } = useChoice();
  return (
    <RadixDropdown.Root modal={false}>
      <RadixDropdown.Trigger asChild>{trigger}</RadixDropdown.Trigger>
      <RadixDropdown.Portal>
        <RadixDropdown.Content
          aria-label={label}
          aria-labelledby={undefined}
          align={align}
          sideOffset={6}
          collisionPadding={8}
          onKeyDown={(event) => event.stopPropagation()}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(panel, "max-h-(--radix-dropdown-menu-content-available-height)")}
        >
          <Items parts={RadixDropdown} items={items} choose={choose} />
        </RadixDropdown.Content>
      </RadixDropdown.Portal>
    </RadixDropdown.Root>
  );
}

/** Opens on a right click, or on the menu key while something inside `children` has focus. */
/** Turned off, the right mouse button does what it does elsewhere. */
export function ContextMenu({ items, disabled = false, children }: { items: MenuItem[]; disabled?: boolean; children: ReactElement }) {
  const { choose, onCloseAutoFocus } = useChoice();
  return (
    <RadixContext.Root modal={false}>
      <RadixContext.Trigger asChild disabled={disabled}>{children}</RadixContext.Trigger>
      <RadixContext.Portal>
        <RadixContext.Content
          collisionPadding={8}
          onKeyDown={(event) => event.stopPropagation()}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(panel, "max-h-(--radix-context-menu-content-available-height)")}
        >
          <Items parts={RadixContext} items={items} choose={choose} />
        </RadixContext.Content>
      </RadixContext.Portal>
    </RadixContext.Root>
  );
}

/** Runs the choice once focus is back, so a dialog it opens knows where to return to. */
function useChoice() {
  const chosen = useRef<(() => void) | null>(null);
  return {
    choose: (action: () => void) => {
      chosen.current = action;
    },
    onCloseAutoFocus: () => {
      const action = chosen.current;
      chosen.current = null;
      if (action) queueMicrotask(action);
    },
  };
}

function Items({ parts, items, choose }: { parts: Parts; items: MenuItem[]; choose: (action: () => void) => void }) {
  return items.map((item, index) => {
    if (item === "separator") return <parts.Separator key={index} className="mx-1 my-1.5 h-px bg-border" />;
    const { label, icon: Icon, disabled = false } = item;
    const name = (
      <>
        {Icon && <Icon aria-hidden />}
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </>
    );
    if (item.items) {
      return (
        <parts.Sub key={index}>
          <parts.SubTrigger disabled={disabled} className={cn(row, "data-[state=open]:bg-accent")}>
            {name}
            <ChevronRight aria-hidden className="text-muted-foreground" />
          </parts.SubTrigger>
          <parts.Portal>
            <parts.SubContent collisionPadding={8} sideOffset={4} className={cn(panel, "max-h-80")}>
              <Items parts={parts} items={item.items} choose={choose} />
            </parts.SubContent>
          </parts.Portal>
        </parts.Sub>
      );
    }
    return (
      <parts.Item
        key={index}
        disabled={disabled}
        onSelect={() => choose(item.onSelect)}
        className={cn(row, item.destructive && "text-destructive")}
      >
        {name}
        {item.keys && <Keys keys={item.keys} />}
      </parts.Item>
    );
  });
}
