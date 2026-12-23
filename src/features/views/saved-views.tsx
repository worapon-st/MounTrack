import { Bookmark, Check, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Layout, SavedView, ViewConfig } from "@/api";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, type MenuItem } from "@/components/ui/menu";
import type { Scope } from "@/features/data/workspace";
import { deleteItems } from "@/features/places/delete-items";
import { NameDialog } from "@/features/places/name-dialog";
import { projectViews, type ProjectView } from "@/features/project/views";
import { useShell } from "@/features/shell/shell-context";

type SavedViewsProps = {
  scope: Scope;
  layout: Layout;
  config: ViewConfig;
  saved: SavedView[];
  onShow: (view: ProjectView) => void;
};

/** Keeps the filters, sorting and fields of now under a name, and brings them back. */
export function SavedViews({ scope, layout, config, saved, onShow }: SavedViewsProps) {
  const shell = useShell();
  const { run, write, setOverlay } = shell;
  const [naming, setNaming] = useState(false);
  const now = JSON.stringify(config);
  const isShown = (view: SavedView) => view.layout === layout && JSON.stringify(view.config) === now;

  const open = (view: SavedView) => {
    run({ kind: "saveView", id: null, scope, layout: view.layout, config: view.config });
    onShow(view.layout);
  };
  const changeItems = (view: SavedView): MenuItem[] => [
    {
      label: "Replace with what is shown",
      icon: RefreshCw,
      disabled: isShown(view),
      onSelect: () => run({ kind: "saveView", id: view.id, scope, layout, config }),
    },
    { label: "Rename", icon: Pencil, onSelect: () => setOverlay({ kind: "rename", item: { kind: "view", id: view.id } }) },
    { label: "Move to Trash", icon: Trash2, destructive: true, onSelect: () => deleteItems(shell, [{ kind: "view", id: view.id }]) },
  ];

  return (
    <>
      <Menu
        label="Saved views"
        trigger={<IconButton icon={Bookmark} variant="outline" label="Saved views" />}
        items={[
          ...saved.map((view) => ({
            label: view.name ?? "",
            icon: isShown(view) ? Check : (projectViews.find(({ value }) => value === view.layout)?.icon ?? Bookmark),
            onSelect: () => open(view),
          })),
          ...(saved.length > 0 ? ["separator" as const] : []),
          { label: "Save this view", icon: Plus, onSelect: () => setNaming(true) },
          ...(saved.length > 0
            ? [{ label: "Change a view", icon: Pencil, items: saved.map((view) => ({ label: view.name ?? "", items: changeItems(view) })) }]
            : []),
        ]}
      />
      {naming && (
        <NameDialog
          title="Save this view"
          about="It keeps the filters, the sorting, the groups and the fields that show now."
          placeholder="Due this week"
          action="Save view"
          onSubmit={async (name) => {
            await write({ kind: "createView", scope, layout, name, config });
            setNaming(false);
          }}
          onClose={() => setNaming(false)}
        />
      )}
    </>
  );
}
