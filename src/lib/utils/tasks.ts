import type { Task } from "@/lib/types/database";

/** Parents first (by due date), each followed by its workflow children in step order. */
export function nestWorkflowTasks<T extends Task>(tasks: T[]): T[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const childrenByParent = new Map<string, T[]>();

  for (const t of tasks) {
    if (!t.parent_task_id) continue;
    const list = childrenByParent.get(t.parent_task_id) ?? [];
    list.push(t);
    childrenByParent.set(t.parent_task_id, list);
  }

  for (const list of childrenByParent.values()) {
    list.sort(
      (a, b) =>
        (a.workflow_step_position ?? 0) - (b.workflow_step_position ?? 0) ||
        a.due_date.localeCompare(b.due_date)
    );
  }

  const roots = tasks
    .filter((t) => !t.parent_task_id || !byId.has(t.parent_task_id))
    .sort((a, b) => {
      const aRoot = !a.parent_task_id ? 0 : 1;
      const bRoot = !b.parent_task_id ? 0 : 1;
      if (aRoot !== bRoot) return aRoot - bRoot;
      return a.due_date.localeCompare(b.due_date);
    });

  const ordered: T[] = [];
  const seen = new Set<string>();

  for (const root of roots) {
    if (seen.has(root.id)) continue;
    ordered.push(root);
    seen.add(root.id);
    if (!root.parent_task_id) {
      for (const child of childrenByParent.get(root.id) ?? []) {
        if (seen.has(child.id)) continue;
        ordered.push(child);
        seen.add(child.id);
      }
    }
  }

  for (const t of tasks) {
    if (!seen.has(t.id)) ordered.push(t);
  }

  return ordered;
}
