"use server";

import { createClient } from "@/lib/supabase/server";
import { assertCanAssign, countUsedToday } from "@/lib/utils/capacity";
import type { CapacityTask } from "@/lib/utils/capacity";

/**
 * Load org policy + assignee limit and reject if assigning would exceed capacity
 * when the org blocks over-limit work.
 */
export async function checkCapacityForAssign(opts: {
  orgId: string;
  assigneeId: string;
  dueDate: string;
  excludeTaskId?: string;
  /** Extra tasks already counted in this request (e.g. import batch). */
  extraUsed?: number;
}): Promise<string | null> {
  const supabase = await createClient();
  const [{ data: org }, { data: assignee }] = await Promise.all([
    supabase
      .from("organizations")
      .select("capacity_block_overwork")
      .eq("id", opts.orgId)
      .single(),
    supabase
      .from("profiles")
      .select("id, full_name, max_tasks_per_day")
      .eq("id", opts.assigneeId)
      .single(),
  ]);

  if (!assignee) return "Assignee not found";
  if (!org?.capacity_block_overwork) return null;
  if (assignee.max_tasks_per_day == null) return null;

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, assignee_id, due_date, state:task_states(is_terminal)")
    .eq("assignee_id", opts.assigneeId)
    .is("parent_task_id", null)
    .lte("due_date", opts.dueDate);

  const capacityTasks: CapacityTask[] = ((tasks ?? []) as {
    id: string;
    assignee_id: string | null;
    due_date: string;
    state: { is_terminal: boolean } | { is_terminal: boolean }[] | null;
  }[]).map((t) => {
    const state = Array.isArray(t.state) ? t.state[0] : t.state;
    return {
      id: t.id,
      assignee_id: t.assignee_id,
      due_date: t.due_date,
      is_terminal: state?.is_terminal ?? false,
    };
  });

  const used =
    countUsedToday(
      capacityTasks,
      opts.assigneeId,
      opts.dueDate,
      opts.excludeTaskId
    ) + (opts.extraUsed ?? 0);

  return assertCanAssign({
    blockOverwork: true,
    maxTasksPerDay: assignee.max_tasks_per_day,
    usedToday: used,
    assigneeName: assignee.full_name,
  });
}
