import { AppWindow, Ellipsis } from "lucide-react";
import { useEffect } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { getPanel, setPanel } from "@/features/agent/panel-store";
import { SidePanel } from "@/features/shell/page";
import { useShell } from "@/features/shell/shell-context";
import { taskMenu } from "@/features/tasks/task-menu";
import { TaskDetail } from "./task-detail";
import { TaskPlace, TaskSteps } from "./task-header";

type TaskPanelProps = {
  id: string;
  onClose: () => void;
  /** Shows the next or previous task of the view beside it. */
  onStep: (id: string) => void;
};

/** One task beside the view it is in. */
export function TaskPanel({ id, onClose, onStep }: TaskPanelProps) {
  const shell = useShell();
  const task = shell.workspace.task.get(id);
  // “This task” in a request is the one beside the view.
  useEffect(() => {
    setPanel({ beside: id });
    return () => {
      if (getPanel().beside === id) setPanel({ beside: null });
    };
  }, [id]);
  if (!task) return null;
  const openTab = () => shell.open({ kind: "task", id });
  return (
    <SidePanel
      title={task.title}
      onClose={onClose}
      header={
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <TaskPlace task={task} />
          <TaskSteps id={id} onStep={onStep}>
            <IconButton icon={AppWindow} size="sm" label="Open in a tab" keys={["Ctrl", "Enter"]} onClick={openTab} />
            <Menu
              label={task.title}
              items={taskMenu(shell, { ids: [id], openTab })}
              trigger={<IconButton icon={Ellipsis} size="sm" label="More" />}
            />
          </TaskSteps>
        </div>
      }
    >
      <TaskDetail key={id} task={task} narrow />
    </SidePanel>
  );
}
