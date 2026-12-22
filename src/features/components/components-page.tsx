import { Calendar, Check, LayoutGrid, List, PanelRight, Plus, Star, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AgentMark } from "@/components/agent/agent-mark";
import { AgentButton, Suggestion, SuggestionBar, SuggestionChip } from "@/components/agent/suggestion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Field } from "@/components/ui/input";
import { Keys } from "@/components/ui/keys";
import { PriorityIcon } from "@/components/ui/priority-icon";
import { Segmented } from "@/components/ui/segmented";
import { ErrorState } from "@/components/ui/state";
import { StatusIcon } from "@/components/ui/status-icon";
import { Page, SidePanel } from "@/features/shell/page";

/** Every base component in both themes, to compare with DESIGN.md. */
export function ComponentsPage() {
  const [panelOpen, setPanelOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  return (
    <>
      <Page
        title="Components"
        actions={
          <>
            <Button onClick={() => setDialogOpen(true)}>Open dialog</Button>
            <Button onClick={() => setPanelOpen(!panelOpen)}>
              <PanelRight /> Open side panel
            </Button>
          </>
        }
      >
        <div className="grid gap-4 @4xl:grid-cols-2">
          {(["dark", "light"] as const).map((theme) => (
            <div key={theme} data-testid={theme} className={`${theme} rounded-lg border bg-background p-6 text-foreground`}>
              <Samples />
            </div>
          ))}
        </div>
      </Page>
      {panelOpen && (
        <SidePanel title="Side panel" onClose={() => setPanelOpen(false)}>
          <p className="text-muted-foreground">An item opens here while its list stays in view.</p>
        </SidePanel>
      )}
      {dialogOpen && (
        <Dialog title="Dialog" onClose={() => setDialogOpen(false)}>
          <p className="px-5 pt-1.5 pb-5 text-muted-foreground">Escape or a click outside closes it.</p>
        </Dialog>
      )}
    </>
  );
}

const views = [
  { value: "board", label: "Board", icon: LayoutGrid },
  { value: "list", label: "List", icon: List },
  { value: "calendar", label: "Calendar", icon: Calendar },
] as const;

function Samples() {
  const [view, setView] = useState<(typeof views)[number]["value"]>("board");
  const [done, setDone] = useState(true);
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-7">
      <Section title="Type">
        <p className="text-doc font-semibold">Doc title กู้ข้อมูลที่ปั๊มน้ำ</p>
        <p className="text-task font-semibold">Task title ผู้ใหญ่ซื้อปี๊บ</p>
        <p className="text-page font-semibold">Page title ชื่อหน้า</p>
        <p className="text-section font-semibold">Section heading หัวข้อ</p>
        <p className="text-body">Doc body. ค้นหาภาษาไทยได้ด้วย trigram index</p>
        <p>Interface text ข้อความในหน้าจอ</p>
        <p className="text-meta text-muted-foreground tabular-nums">Metadata ข้อมูลเสริม 1h 48m</p>
        <p className="font-mono">const code = "mono";</p>
      </Section>
      <Section title="Buttons">
        <Wrap>
          <Button variant="primary">
            <Plus /> New task
          </Button>
          <Button>Cancel</Button>
          <Button variant="ghost">Skip</Button>
          <Button variant="destructive">Delete list</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm">Small</Button>
          <IconButton icon={Star} label="Add to favourites" />
        </Wrap>
      </Section>
      <Section title="Fields and choices">
        <Field label="Name" placeholder="Personal" />
        <Field label="Due date" defaultValue="31 Feb" error="February has no day 31." />
        <Checkbox label="Tasks and statuses" checked={done} onCheckedChange={setDone} />
        <Checkbox label="Custom field values" checked={open} onCheckedChange={setOpen} />
        <Segmented label="View" value={view} onValueChange={setView} options={views} />
        <Keys keys={["Ctrl", "Shift", "K"]} />
      </Section>
      <Section title="Status and priority">
        <Wrap>
          {(["todo", "progress", "review", "done"] as const).map((status) => (
            <StatusIcon key={status} status={status} />
          ))}
          <span className="w-4" />
          {(["urgent", "high", "normal", "low", "none"] as const).map((priority) => (
            <PriorityIcon key={priority} priority={priority} />
          ))}
        </Wrap>
      </Section>
      <Section title="Suggestions">
        <SuggestionBar count={3} onApproveAll={() => undefined} onRejectAll={() => undefined} />
        <Suggestion className="grid gap-3 p-3.5">
          <div className="flex items-center gap-2.5 font-medium">
            <AgentMark working /> Test restoring a backup
          </div>
          <div className="flex items-center gap-2">
            <SuggestionChip>Fri 25 Dec</SuggestionChip>
            <span className="flex-1" />
            <AgentButton size="sm">
              <Check /> Approve
            </AgentButton>
            <Button size="sm">
              <X /> Reject
            </Button>
          </div>
        </Suggestion>
      </Section>
      <Section title="Error">
        <ErrorState title="The backup did not finish" message="Drive E: is full. Free some space, then try again." onRetry={() => undefined} />
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid justify-items-start gap-3 *:max-w-full">
      <h2 className="w-full border-b pb-2 text-meta text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Wrap({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2.5">{children}</div>;
}
