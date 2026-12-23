import { Calendar, Check, Copy, Ellipsis, FolderInput, LayoutGrid, List, PanelRight, Plus, Star, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AgentMark } from "@/components/agent/agent-mark";
import { AgentButton, Suggestion, SuggestionBar, SuggestionChip } from "@/components/agent/suggestion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Field } from "@/components/ui/input";
import { Keys } from "@/components/ui/keys";
import { ContextMenu, Menu, type MenuItem } from "@/components/ui/menu";
import { OptionList } from "@/components/ui/option-list";
import { Popover } from "@/components/ui/popover";
import { PriorityIcon, type Priority } from "@/components/ui/priority-icon";
import { Segmented } from "@/components/ui/segmented";
import { ErrorState } from "@/components/ui/state";
import { StatusIcon } from "@/components/ui/status-icon";
import { TextArea } from "@/components/ui/text-area";
import { toast } from "@/components/ui/toast";
import { Page, SidePanel } from "@/features/shell/page";
import { formatDue, todayKey } from "@/lib/calendar";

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

const nothing = () => undefined;
const menuItems: MenuItem[] = [
  { label: "Copy link", icon: Copy, keys: ["Ctrl", "L"], onSelect: nothing },
  {
    label: "Move to",
    icon: FolderInput,
    items: [
      { label: "ProjTracker", onSelect: nothing },
      { label: "Reading list", onSelect: nothing },
    ],
  },
  { label: "Not available here", disabled: true, onSelect: nothing },
  "separator",
  { label: "Move to Trash", icon: Trash2, destructive: true, onSelect: nothing },
];

const priorities = (
  [
    ["urgent", "Urgent"],
    ["high", "High"],
    ["normal", "Normal"],
    ["low", "Low"],
    ["none", "No priority"],
  ] as const
).map(([value, label]) => ({ value, label, icon: <PriorityIcon priority={value} /> }));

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
          {(["todo", "progress", "review", "done", "cancelled"] as const).map((status) => (
            <StatusIcon key={status} status={status} />
          ))}
          <StatusIcon filled={0.25} tone="progress" label="Started" />
          <span className="w-4" />
          {(["urgent", "high", "normal", "low", "none"] as const).map((priority) => (
            <PriorityIcon key={priority} priority={priority} />
          ))}
        </Wrap>
      </Section>
      <Section title="Panels, menus and messages">
        <Floating />
        <TextArea label="Description" placeholder="Add a description" defaultValue="Page text that can be edited in place. ข้อความที่แก้ไขได้" />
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

function Floating() {
  const [priority, setPriority] = useState<Priority>("high");
  const [tags, setTags] = useState(["ux"]);
  const [allTags, setAllTags] = useState(["ux", "database", "docs"]);
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const toggle = (tag: string) => setTags(tags.includes(tag) ? tags.filter((other) => other !== tag) : [...tags, tag]);
  return (
    <Wrap>
      <Popover label="Priority" trigger={<Button>Choose priority</Button>}>
        {(close) => (
          <OptionList
            label="Priority"
            placeholder="Set priority"
            options={priorities}
            selected={[priority]}
            onSelect={(next) => {
              setPriority(next);
              close();
            }}
          />
        )}
      </Popover>
      <Popover label="Tags" trigger={<Button>Choose tags</Button>}>
        <OptionList
          multiple
          label="Tags"
          placeholder="Find or create a tag"
          options={allTags.map((tag) => ({ value: tag, label: tag }))}
          selected={tags}
          onSelect={toggle}
          onCreate={(tag) => {
            setAllTags([...allTags, tag]);
            setTags([...tags, tag]);
          }}
        />
      </Popover>
      <Popover label="Due date" trigger={<Button>{day ? formatDue(day, todayKey()) : "Choose date"}</Button>}>
        <DatePicker label="Due date" value={day} onChange={setDay} time={time} onTimeChange={setTime} />
      </Popover>
      <Menu label="Task actions" items={menuItems} trigger={<IconButton icon={Ellipsis} label="More" />} />
      <ContextMenu items={menuItems}>
        <Button>Right-click me</Button>
      </ContextMenu>
      <Button onClick={() => toast({ message: "Moved “Write the product spec” to Trash.", action: { label: "Undo", onSelect: nothing } })}>
        Show message
      </Button>
      <Button onClick={() => toast({ message: "The change was not saved. The disk is full.", tone: "error" })}>Show error</Button>
    </Wrap>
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
