"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { canManageTasks, canAssignTo } from "@/lib/utils/permissions";
import { calcStepDueDate } from "@/lib/utils/dates";
import { parseDefinitionOfDone } from "@/lib/utils/definition-of-done";
import type { ActionState } from "@/lib/actions/auth";
import type { DefinitionOfDoneItem, WorkflowStep } from "@/lib/types/database";
import { checkCapacityForAssign } from "@/lib/actions/capacity-check";

const stagePlanSchema = z.array(
  z.object({
    stepId: z.string().uuid(),
    assigneeId: z
      .union([z.string().uuid(), z.literal("")])
      .optional()
      .transform((v) => (v ? v : null)),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
);

const contentFields = {
  caption: z.string().optional(),
  subcopy: z.string().optional(),
  feed: z.string().optional(),
  notes: z.string().optional(),
  postedLink: z.string().optional(),
};

const taskSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  ...contentFields,
  assigneeId: z.string().uuid().optional().or(z.literal("")),
  clientId: z.string().uuid().optional().or(z.literal("")),
  stateId: z.string().uuid(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a due date"),
  workflowId: z.string().uuid().optional().or(z.literal("")),
  stages: z.string().optional(),
});

async function checkAssigneeScope(
  profile: { id: string; role: "founder" | "admin" | "member" },
  assigneeId: string
): Promise<string | null> {
  const supabase = await createClient();
  const { data: target } = await supabase
    .from("profiles")
    .select("id, admin_id")
    .eq("id", assigneeId)
    .single();
  if (!target) return "Assignee not found";
  if (!canAssignTo(profile, target))
    return "You can only assign tasks to your own team members";
  return null;
}

function revalidateTaskPaths() {
  revalidatePath("/tasks");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
}

function parseStagesJson(raw: string | undefined) {
  if (!raw?.trim()) return null;
  try {
    const parsed = stagePlanSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid stages" };
    return { data: parsed.data };
  } catch {
    return { error: "Invalid stages JSON" };
  }
}

async function resolveProgressStates(orgId: string) {
  const supabase = await createClient();
  const [{ data: openState }, { data: doneState }] = await Promise.all([
    supabase
      .from("task_states")
      .select("id")
      .eq("org_id", orgId)
      .eq("is_terminal", false)
      .order("position", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("task_states")
      .select("id")
      .eq("org_id", orgId)
      .eq("is_terminal", true)
      .order("position", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  return { openStateId: openState?.id ?? null, doneStateId: doneState?.id ?? null };
}

/** Sync org state_id for metrics: last workflow stage → Done, else In Progress. */
async function stateIdForWorkflowStep(
  orgId: string,
  steps: WorkflowStep[],
  stepId: string
): Promise<string | null> {
  const { openStateId, doneStateId } = await resolveProgressStates(orgId);
  if (!steps.length) return openStateId;
  const maxPos = Math.max(...steps.map((s) => s.position));
  const step = steps.find((s) => s.id === stepId);
  if (step && step.position === maxPos) return doneStateId ?? openStateId;
  return openStateId ?? doneStateId;
}

export async function createTask(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = taskSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  let currentStepId: string | null = null;
  let assigneeId = d.assigneeId || null;
  let stateId = d.stateId;
  let stageRows: {
    workflow_step_id: string;
    assignee_id: string | null;
    due_date: string;
  }[] = [];

  if (d.workflowId) {
    const { data: steps } = await supabase
      .from("workflow_steps")
      .select("*")
      .eq("workflow_id", d.workflowId)
      .order("position");
    const workflowSteps = (steps ?? []) as WorkflowStep[];
    if (workflowSteps.length === 0) {
      return { error: "Selected workflow has no stages" };
    }

    const stagesParsed = parseStagesJson(d.stages);
    if (stagesParsed && "error" in stagesParsed && stagesParsed.error) {
      return { error: stagesParsed.error };
    }
    const overrides = stagesParsed && "data" in stagesParsed ? stagesParsed.data : null;
    const overrideByStep = new Map(
      (overrides ?? []).map((s) => [s.stepId, s])
    );

    stageRows = workflowSteps.map((s) => {
      const o = overrideByStep.get(s.id);
      return {
        workflow_step_id: s.id,
        assignee_id: o?.assigneeId ?? null,
        due_date: o?.dueDate ?? calcStepDueDate(d.dueDate, s.due_date_offset_days),
      };
    });

    const first = workflowSteps[0]!;
    currentStepId = first.id;
    const firstPlan = stageRows.find((r) => r.workflow_step_id === first.id);
    assigneeId = firstPlan?.assignee_id ?? null;

    const synced = await stateIdForWorkflowStep(
      profile.org_id,
      workflowSteps,
      first.id
    );
    if (synced) stateId = synced;
  }

  if (assigneeId) {
    const scopeErr = await checkAssigneeScope(profile, assigneeId);
    if (scopeErr) return { error: scopeErr };
    const dueForCapacity =
      stageRows.find((r) => r.workflow_step_id === currentStepId)?.due_date ??
      d.dueDate;
    const capErr = await checkCapacityForAssign({
      orgId: profile.org_id,
      assigneeId,
      dueDate: dueForCapacity,
    });
    if (capErr) return { error: capErr };
  }

  // Validate optional stage assignees
  for (const row of stageRows) {
    if (!row.assignee_id) continue;
    const scopeErr = await checkAssigneeScope(profile, row.assignee_id);
    if (scopeErr) return { error: scopeErr };
  }

  let definitionOfDone: DefinitionOfDoneItem[] = [];
  if (d.clientId) {
    const { data: client } = await supabase
      .from("clients")
      .select("definition_of_done")
      .eq("id", d.clientId)
      .single();
    definitionOfDone = parseDefinitionOfDone(client?.definition_of_done);
  }

  const { data: task, error } = await supabase
    .from("tasks")
    .insert({
      org_id: profile.org_id,
      title: d.title,
      description: d.description || null,
      caption: d.caption || null,
      subcopy: d.subcopy || null,
      feed: d.feed || null,
      notes: d.notes || null,
      posted_link: d.postedLink || null,
      definition_of_done: definitionOfDone,
      created_by: profile.id,
      assignee_id: assigneeId,
      client_id: d.clientId || null,
      state_id: stateId,
      due_date: d.dueDate,
      workflow_id: d.workflowId || null,
      current_step_id: currentStepId,
    })
    .select()
    .single();
  if (error) return { error: error.message };

  if (stageRows.length > 0) {
    const { error: stageErr } = await supabase.from("task_stages").insert(
      stageRows.map((r) => ({
        task_id: task.id,
        workflow_step_id: r.workflow_step_id,
        assignee_id: r.assignee_id,
        due_date: r.due_date,
      }))
    );
    if (stageErr) return { error: stageErr.message };
  }

  revalidateTaskPaths();
  return {};
}

const updateSchema = taskSchema.extend({ taskId: z.string().uuid() });

export async function updateTask(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("tasks")
    .select("id, workflow_id, current_step_id, assignee_id")
    .eq("id", d.taskId)
    .single();
  if (!existing) return { error: "Task not found" };

  let assigneeId = d.assigneeId || null;
  const stagesParsed = parseStagesJson(d.stages);

  if (existing.workflow_id && stagesParsed && "data" in stagesParsed && stagesParsed.data) {
    for (const row of stagesParsed.data) {
      if (!row.assigneeId) continue;
      const scopeErr = await checkAssigneeScope(profile, row.assigneeId);
      if (scopeErr) return { error: scopeErr };
    }

    for (const row of stagesParsed.data) {
      const { error: stageErr } = await supabase
        .from("task_stages")
        .update({
          assignee_id: row.assigneeId,
          due_date: row.dueDate,
        })
        .eq("task_id", d.taskId)
        .eq("workflow_step_id", row.stepId);
      if (stageErr) return { error: stageErr.message };
    }

    // Keep task.assignee_id aligned with current stage plan if stages updated
    if (existing.current_step_id) {
      const currentPlan = stagesParsed.data.find(
        (s) => s.stepId === existing.current_step_id
      );
      if (currentPlan) assigneeId = currentPlan.assigneeId;
    }
  }

  if (assigneeId) {
    const scopeErr = await checkAssigneeScope(profile, assigneeId);
    if (scopeErr) return { error: scopeErr };
    const capErr = await checkCapacityForAssign({
      orgId: profile.org_id,
      assigneeId,
      dueDate: d.dueDate,
      excludeTaskId: d.taskId,
    });
    if (capErr) return { error: capErr };
  }

  const { error } = await supabase
    .from("tasks")
    .update({
      title: d.title,
      description: d.description || null,
      caption: d.caption || null,
      subcopy: d.subcopy || null,
      feed: d.feed || null,
      notes: d.notes || null,
      posted_link: d.postedLink || null,
      assignee_id: assigneeId,
      client_id: d.clientId || null,
      state_id: d.stateId,
      due_date: d.dueDate,
    })
    .eq("id", d.taskId);
  if (error) return { error: error.message };
  revalidateTaskPaths();
  return {};
}

/** Change org task_state (non-workflow tasks) or no-op guard. */
export async function changeTaskState(
  taskId: string,
  stateId: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select("id, assignee_id, workflow_id, current_step_id")
    .eq("id", taskId)
    .single();
  if (!task) return { error: "Task not found" };

  if (task.workflow_id && task.current_step_id) {
    return { error: "Use stage change for workflow tasks" };
  }

  if (profile.role === "member" && task.assignee_id !== profile.id) {
    return { error: "You can only update your own tasks" };
  }

  const { data: newState } = await supabase
    .from("task_states")
    .select("id, is_terminal")
    .eq("id", stateId)
    .single();
  if (!newState) return { error: "Invalid state" };

  const { error } = await supabase
    .from("tasks")
    .update({ state_id: stateId })
    .eq("id", taskId);
  if (error) return { error: error.message };

  revalidateTaskPaths();
  return {};
}

/** Advance / move a workflow task to a stage (2C handoff). */
export async function changeTaskStage(
  taskId: string,
  stepId: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select("id, org_id, assignee_id, workflow_id, current_step_id")
    .eq("id", taskId)
    .single();
  if (!task) return { error: "Task not found" };
  if (!task.workflow_id) return { error: "Task has no workflow" };

  if (profile.role === "member" && task.assignee_id !== profile.id) {
    return { error: "You can only update your own tasks" };
  }

  const { data: steps } = await supabase
    .from("workflow_steps")
    .select("*")
    .eq("workflow_id", task.workflow_id)
    .order("position");
  const workflowSteps = (steps ?? []) as WorkflowStep[];
  const target = workflowSteps.find((s) => s.id === stepId);
  if (!target) return { error: "Invalid stage" };

  const { data: stagePlan } = await supabase
    .from("task_stages")
    .select("assignee_id, due_date")
    .eq("task_id", taskId)
    .eq("workflow_step_id", stepId)
    .maybeSingle();

  const nextAssignee = stagePlan?.assignee_id ?? null;

  if (nextAssignee) {
    const capErr = await checkCapacityForAssign({
      orgId: task.org_id,
      assigneeId: nextAssignee,
      dueDate: stagePlan?.due_date ?? new Date().toISOString().slice(0, 10),
      excludeTaskId: taskId,
    });
    if (capErr) return { error: capErr };
  }

  // Mark prior stages completed / clear completed on rework to earlier stages
  const targetPos = target.position;
  for (const s of workflowSteps) {
    if (s.position < targetPos) {
      await supabase
        .from("task_stages")
        .update({ completed_at: new Date().toISOString() })
        .eq("task_id", taskId)
        .eq("workflow_step_id", s.id)
        .is("completed_at", null);
    } else {
      await supabase
        .from("task_stages")
        .update({ completed_at: null })
        .eq("task_id", taskId)
        .eq("workflow_step_id", s.id);
    }
  }

  const syncedState = await stateIdForWorkflowStep(
    task.org_id,
    workflowSteps,
    stepId
  );

  const { error } = await supabase
    .from("tasks")
    .update({
      current_step_id: stepId,
      assignee_id: nextAssignee,
      ...(syncedState ? { state_id: syncedState } : {}),
    })
    .eq("id", taskId);
  if (error) return { error: error.message };

  revalidateTaskPaths();
  return {};
}

/** Send a workflow task back to an earlier stage (rework). */
export async function requestWorkflowChanges(
  taskId: string,
  targetStepId: string,
  note?: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select(
      "id, org_id, assignee_id, workflow_id, current_step_id, notes"
    )
    .eq("id", taskId)
    .single();
  if (!task?.workflow_id || !task.current_step_id) {
    return { error: "Only workflow tasks can request changes" };
  }

  const allowed =
    canManageTasks(profile.role) || task.assignee_id === profile.id;
  if (!allowed) return { error: "Not allowed" };

  const { data: steps } = await supabase
    .from("workflow_steps")
    .select("*")
    .eq("workflow_id", task.workflow_id)
    .order("position");
  const workflowSteps = (steps ?? []) as WorkflowStep[];
  const current = workflowSteps.find((s) => s.id === task.current_step_id);
  const target = workflowSteps.find((s) => s.id === targetStepId);
  if (!current || !target) return { error: "Invalid stage" };
  if (target.position >= current.position) {
    return { error: "You can only send work back to an earlier stage" };
  }

  const noteText = note?.trim()
    ? `\n\n[Changes requested] ${note.trim()}`
    : "\n\n[Changes requested]";

  await supabase
    .from("tasks")
    .update({
      notes: `${task.notes ?? ""}${noteText}`.trim(),
    })
    .eq("id", taskId);

  return changeTaskStage(taskId, targetStepId);
}

export async function deleteTask(taskId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) return { error: error.message };
  revalidateTaskPaths();
  return {};
}

/** Toggle a Definition of Done checklist item (assignee or manager). */
export async function toggleDefinitionOfDoneItem(
  taskId: string,
  index: number,
  done: boolean
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select("id, assignee_id, definition_of_done")
    .eq("id", taskId)
    .single();
  if (!task) return { error: "Task not found" };

  const allowed =
    canManageTasks(profile.role) || task.assignee_id === profile.id;
  if (!allowed) return { error: "Not allowed" };

  const items = (Array.isArray(task.definition_of_done)
    ? task.definition_of_done
    : []) as DefinitionOfDoneItem[];
  if (index < 0 || index >= items.length) return { error: "Invalid item" };

  const next = items.map((item, i) =>
    i === index ? { ...item, done } : item
  );

  const { error } = await supabase
    .from("tasks")
    .update({ definition_of_done: next })
    .eq("id", taskId);
  if (error) return { error: error.message };

  revalidateTaskPaths();
  return {};
}
