import { Ellipsis, FileText, Link, Pencil, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import type { AppError } from "@/api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Field } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import type { Scope } from "@/features/data/workspace";
import { PickDoc } from "@/features/docs/pick-doc";
import { deleteItems } from "@/features/places/delete-items";
import { useShell } from "@/features/shell/shell-context";
import { openLink } from "@/features/task/use-changes";
import { Chip } from "@/features/tasks/chip";
import { PropertyRow, quietChip } from "./property-row";

/** Docs and web links that belong to a project. */
export function Resources({ scope }: { scope: Scope }) {
  const shell = useShell();
  const [adding, setAdding] = useState<"address" | "doc" | null>(null);
  const own = shell.workspace.structure.resources.filter((resource) => resource.item.id === scope.id);
  return (
    <PropertyRow label="Resources">
      {own.map(({ id, name, url }) => (
        <span key={id} className="group/link inline-flex max-w-full items-center">
          <ResourceChip name={name} url={url} />
          <Menu
            label={name}
            align="start"
            trigger={
              <IconButton
                icon={Ellipsis}
                size="sm"
                label={`More for ${name}`}
                className="opacity-0 group-hover/link:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
              />
            }
            items={[
              { label: "Rename", icon: Pencil, onSelect: () => shell.setOverlay({ kind: "rename", item: { kind: "resource", id } }) },
              { label: "Move to Trash", icon: Trash2, destructive: true, onSelect: () => deleteItems(shell, [{ kind: "resource", id }]) },
            ]}
          />
        </span>
      ))}
      <Menu
        label="Add a resource"
        align="start"
        trigger={
          own.length > 0 ? (
            <IconButton icon={Plus} size="sm" label="Add a resource" />
          ) : (
            <Chip label="Resources" empty className={quietChip}>
              <Plus aria-hidden /> Add a doc or a link
            </Chip>
          )
        }
        items={[
          { label: "Doc", icon: FileText, onSelect: () => setAdding("doc") },
          { label: "Web link", icon: Link, onSelect: () => setAdding("address") },
        ]}
      />
      {adding === "address" && <NewLink scope={scope} onClose={() => setAdding(null)} />}
      {adding === "doc" && (
        <PickDoc
          onClose={() => setAdding(null)}
          onPick={(id, title) => shell.run({ kind: "addResource", item: scope, name: title, url: `doc:${id}` })}
        />
      )}
    </PropertyRow>
  );
}

const docIn = (url: string) => (url.startsWith("doc:") ? url.slice(4) : null);

/** A web address opens in the browser. A doc opens here, under the name it has now. */
function ResourceChip({ name, url }: { name: string; url: string }) {
  const { workspace, open } = useShell();
  const id = docIn(url);
  if (id === null) {
    return (
      <Chip label="Open" title={url} className={quietChip} onClick={() => openLink(url)}>
        <Link aria-hidden />
        <span className="truncate">{name}</span>
      </Chip>
    );
  }
  return (
    <Chip label="Open doc" className={quietChip} onClick={() => open({ kind: "doc", id })}>
      <FileText aria-hidden />
      <span className="truncate">{workspace.doc.get(id)?.title ?? `Missing: ${name}`}</span>
    </Chip>
  );
}

function NewLink({ scope, onClose }: { scope: Scope; onClose: () => void }) {
  const { write } = useShell();
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const help = useId();
  return (
    <Dialog title="Add a link" onClose={onClose}>
      <form
        noValidate
        className="grid gap-4 px-5 pt-1.5 pb-5"
        onSubmit={(event) => {
          event.preventDefault();
          const address = withScheme(url.trim());
          write({ kind: "addResource", item: scope, name: name.trim() || shortened(address), url: address }).then(
            onClose,
            (reason: AppError) => setError(reason.message),
          );
        }}
      >
        <Field
          label="Address"
          autoComplete="off"
          placeholder="https://example.com/plan"
          value={url}
          error={error}
          onChange={(event) => {
            setUrl(event.target.value);
            setError(undefined);
          }}
        />
        <Field
          label="Name"
          autoComplete="off"
          placeholder={shortened(withScheme(url.trim())) || "Backup guide"}
          aria-describedby={help}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <p id={help} className="-mt-2.5 text-meta text-muted-foreground">
          Without a name, the address is shown.
        </p>
        <div className="flex justify-end gap-2.5">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            Add link
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** People leave out https, so it is added for them. */
const withScheme = (url: string) => (url === "" || /^[a-z][a-z\d+.-]*:/i.test(url) ? url : `https://${url}`);
const shortened = (url: string) => url.replace(/^(https?:\/\/(www\.)?|mailto:)|\/$/gi, "");
