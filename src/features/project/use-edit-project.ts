import type { AppError, ProjectEdit } from "@/api";
import type { Scope } from "@/features/data/workspace";
import { useShell } from "@/features/shell/shell-context";

/** Changes a folder or a list as a project. Answers with the reason when it is refused. */
export function useEditProject(scope: Scope) {
  const { write } = useShell();
  return (...edits: ProjectEdit[]): Promise<string | undefined> =>
    write({ kind: "editProject", item: scope, edits }).then(
      () => undefined,
      (error: AppError) => error.message,
    );
}
