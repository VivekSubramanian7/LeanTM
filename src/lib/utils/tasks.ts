import type { Task } from "@/lib/types/database";

/** Flat task list sorted by due date; drops legacy child rows. */
export function flatRootTasks<T extends Task>(tasks: T[]): T[] {
  return tasks
    .filter((t) => !t.parent_task_id)
    .slice()
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}
