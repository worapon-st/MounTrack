import type { Priority, StatusCategory } from "@/api";
import { PriorityIcon } from "@/components/ui/priority-icon";
import type { Workspace } from "@/features/data/workspace";
import { TargetIcon } from "@/features/tabs/targets";
import type { Group } from "@/features/views/arrange";
import { CategoryMark, StatusMark } from "./status-mark";

/** The icon of a column or a section. A custom field has none. */
export function GroupMark({ group: { by, id }, workspace }: { group: Group; workspace: Workspace }) {
  if (by === "status") {
    const status = workspace.status.get(id);
    return status ? <StatusMark status={status} step={workspace.step.get(id)} /> : <CategoryMark category={id as StatusCategory} />;
  }
  if (by === "priority") return <PriorityIcon priority={id as Priority} />;
  if (by === "list") return <TargetIcon target={{ kind: "list", id }} workspace={workspace} />;
  return null;
}
