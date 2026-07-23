"use server";

import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  assertCanAssign,
  buildAvailableCapacityRows,
  countUsedToday,
  expandCapacityTasks,
  type AvailableCapacityRow,
  type CapacityTaskSource,
} from "@/lib/utils/capacity";
import type { Profile, TaskStage, TaskState } from "@/lib/types/database";

/**
 * Load org policy + assignee limit and reject if assigning would exceed capacity
 * when the org blocks over-limit work.
 * Counts incomplete stage assignments by stage due date (workflow) or task due date.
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
    .select(
      "id, assignee_id, due_date, workflow_id, state:task_states(is_terminal), task_stages(id, assignee_id, due_date, completed_at)"
    )
    .eq("org_id", opts.orgId)
    .is("parent_task_id", null);

  const sources: CapacityTaskSource[] = ((tasks ?? []) as {
    id: string;
    assignee_id: string | null;
    due_date: string;
    workflow_id: string | null;
    state: { is_terminal: boolean } | { is_terminal: boolean }[] | null;
    task_stages:
      | {
          id: string;
          assignee_id: string | null;
          due_date: string;
          completed_at: string | null;
        }[]
      | null;
  }[]).map((t) => {
    const state = Array.isArray(t.state) ? t.state[0] : t.state;
    return {
      id: t.id,
      assignee_id: t.assignee_id,
      due_date: t.due_date,
      workflow_id: t.workflow_id,
      is_terminal: state?.is_terminal ?? false,
      task_stages: t.task_stages ?? [],
    };
  });

  const capacityTasks = expandCapacityTasks(sources);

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

/** Dashboard: compute who still has room today (stage-aware). */
export async function fetchAvailableCapacity(): Promise<
  { rows: AvailableCapacityRow[] } | { error: string }
> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder" && profile.role !== "admin") {
    return { error: "Only founders and admins can view available capacity." };
  }

  const supabase = await createClient();
  const [{ data: tasks }, { data: profiles }] = await Promise.all([
    supabase
      .from("tasks")
      .select(
        "id, assignee_id, due_date, workflow_id, state:task_states(is_terminal), task_stages(id, assignee_id, due_date, completed_at)"
      )
      .eq("org_id", profile.org_id)
      .is("parent_task_id", null),
    supabase.from("profiles").select("*").eq("org_id", profile.org_id),
  ]);

  const all = (profiles ?? []) as Profile[];
  const scopeIds = new Set(all.map((p) => p.id));

  type Row = {
    id: string;
    assignee_id: string | null;
    due_date: string;
    workflow_id: string | null;
    state: Pick<TaskState, "is_terminal"> | Pick<TaskState, "is_terminal">[] | null;
    task_stages:
      | Pick<TaskStage, "id" | "assignee_id" | "due_date" | "completed_at">[]
      | null;
  };

  const sources: CapacityTaskSource[] = ((tasks ?? []) as Row[]).map((t) => {
    const state = Array.isArray(t.state) ? t.state[0] : t.state;
    return {
      id: t.id,
      assignee_id: t.assignee_id,
      due_date: t.due_date,
      workflow_id: t.workflow_id,
      is_terminal: state?.is_terminal ?? false,
      task_stages: t.task_stages ?? [],
    };
  });

  const today = new Date().toISOString().slice(0, 10);
  const rows = buildAvailableCapacityRows(
    all.filter((p) => scopeIds.has(p.id)),
    expandCapacityTasks(sources),
    today
  );
  return { rows };
}
