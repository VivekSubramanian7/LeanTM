"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { canManageTasks, canAssignTo } from "@/lib/utils/permissions";
import { calcStepDueDate } from "@/lib/utils/dates";
import {
  nextPendingStep,
  gatesAfterRework,
  initialGatesForSteps,
  type GateStep,
} from "@/lib/utils/workflow-gates";
import type { ActionState } from "@/lib/actions/auth";
import type { WorkflowStep } from "@/lib/types/database";

const taskSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  assigneeId: z.string().uuid().optional().or(z.literal("")),
  clientId: z.string().uuid().optional().or(z.literal("")),
  stateId: z.string().uuid(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a due date"),
  workflowId: z.string().uuid().optional().or(z.literal("")),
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

export async function createTask(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = taskSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  if (d.assigneeId) {
    const scopeErr = await checkAssigneeScope(profile, d.assigneeId);
    if (scopeErr) return { error: scopeErr };
  }

  const supabase = await createClient();
  const { data: task, error } = await supabase
    .from("tasks")
    .insert({
      org_id: profile.org_id,
      title: d.title,
      description: d.description || null,
      created_by: profile.id,
      assignee_id: d.assigneeId || null,
      client_id: d.clientId || null,
      state_id: d.stateId,
      due_date: d.dueDate,
      workflow_id: d.workflowId || null,
    })
    .select()
    .single();
  if (error) return { error: error.message };

  // Applying a workflow: generate one child task per step with offset due dates.
  // First step is active; later steps pending until the previous completes.
  if (d.workflowId) {
    const { data: steps } = await supabase
      .from("workflow_steps")
      .select("*")
      .eq("workflow_id", d.workflowId)
      .order("position");
    if (steps && steps.length > 0) {
      const gates = initialGatesForSteps(steps.length);
      const children = (steps as WorkflowStep[]).map((s, i) => ({
        org_id: profile.org_id,
        title: `${d.title} — ${s.title}`,
        created_by: profile.id,
        state_id: d.stateId,
        client_id: d.clientId || null,
        due_date: calcStepDueDate(d.dueDate, s.due_date_offset_days),
        workflow_id: d.workflowId,
        parent_task_id: task.id,
        workflow_step_position: s.position,
        workflow_gate: gates[i],
      }));
      const { error: childErr } = await supabase.from("tasks").insert(children);
      if (childErr) return { error: childErr.message };
    }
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

  if (d.assigneeId) {
    const scopeErr = await checkAssigneeScope(profile, d.assigneeId);
    if (scopeErr) return { error: scopeErr };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({
      title: d.title,
      description: d.description || null,
      assignee_id: d.assigneeId || null,
      client_id: d.clientId || null,
      state_id: d.stateId,
      due_date: d.dueDate,
    })
    .eq("id", d.taskId);
  if (error) return { error: error.message };
  revalidateTaskPaths();
  return {};
}

export async function changeTaskState(
  taskId: string,
  stateId: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select(
      "id, assignee_id, parent_task_id, workflow_gate, workflow_step_position"
    )
    .eq("id", taskId)
    .single();
  if (!task) return { error: "Task not found" };

  if (profile.role === "member" && task.assignee_id !== profile.id) {
    return { error: "You can only update your own tasks" };
  }

  if (
    task.parent_task_id &&
    task.workflow_gate === "pending" &&
    !canManageTasks(profile.role)
  ) {
    return { error: "This workflow step is not active yet" };
  }

  const { data: newState } = await supabase
    .from("task_states")
    .select("id, is_terminal")
    .eq("id", stateId)
    .single();
  if (!newState) return { error: "Invalid state" };

  const updates: { state_id: string; workflow_gate?: string } = {
    state_id: stateId,
  };

  if (task.parent_task_id && task.workflow_gate) {
    if (newState.is_terminal) {
      updates.workflow_gate = "done";
    }
  }

  const { error } = await supabase
    .from("tasks")
    .update(updates)
    .eq("id", taskId);
  if (error) return { error: error.message };

  // Advance sequential gate when an active step is completed.
  if (
    task.parent_task_id &&
    task.workflow_gate === "active" &&
    newState.is_terminal
  ) {
    const { data: siblings } = await supabase
      .from("tasks")
      .select("id, workflow_step_position, workflow_gate")
      .eq("parent_task_id", task.parent_task_id);

    const next = nextPendingStep(
      (siblings ?? []) as GateStep[],
      taskId
    );
    if (next) {
      await supabase
        .from("tasks")
        .update({ workflow_gate: "active" })
        .eq("id", next.id);
    }
  }

  revalidateTaskPaths();
  return {};
}

export async function requestWorkflowChanges(
  taskId: string,
  targetStepTaskId: string,
  note?: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const { data: current } = await supabase
    .from("tasks")
    .select(
      "id, org_id, assignee_id, parent_task_id, workflow_gate, workflow_step_position"
    )
    .eq("id", taskId)
    .single();
  if (!current?.parent_task_id) {
    return { error: "Only workflow step tasks can request changes" };
  }

  const allowed =
    canManageTasks(profile.role) || current.assignee_id === profile.id;
  if (!allowed) return { error: "Not allowed" };

  if (current.workflow_gate !== "active" && !canManageTasks(profile.role)) {
    return { error: "Only the active step can request changes" };
  }

  const { data: target } = await supabase
    .from("tasks")
    .select(
      "id, parent_task_id, workflow_step_position, description, org_id"
    )
    .eq("id", targetStepTaskId)
    .single();
  if (!target || target.parent_task_id !== current.parent_task_id) {
    return { error: "Target must be an earlier step of the same workflow" };
  }
  if (
    (target.workflow_step_position ?? 0) >=
    (current.workflow_step_position ?? 0)
  ) {
    return { error: "You can only send work back to an earlier step" };
  }

  const { data: siblings } = await supabase
    .from("tasks")
    .select("id, workflow_step_position, workflow_gate")
    .eq("parent_task_id", current.parent_task_id);

  const gateMap = gatesAfterRework(
    (siblings ?? []) as GateStep[],
    targetStepTaskId
  );

  const { data: openState } = await supabase
    .from("task_states")
    .select("id")
    .eq("org_id", current.org_id)
    .eq("is_terminal", false)
    .order("position", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!openState) return { error: "No open task state configured" };

  const noteText = note?.trim()
    ? `\n\n[Changes requested] ${note.trim()}`
    : "\n\n[Changes requested]";

  for (const [id, gate] of gateMap) {
    if (id === targetStepTaskId) {
      const { data: existing } = await supabase
        .from("tasks")
        .select("description")
        .eq("id", id)
        .single();
      const { error } = await supabase
        .from("tasks")
        .update({
          workflow_gate: gate,
          state_id: openState.id,
          description: `${existing?.description ?? ""}${noteText}`.trim(),
        })
        .eq("id", id);
      if (error) return { error: error.message };
    } else {
      const { error } = await supabase
        .from("tasks")
        .update({ workflow_gate: gate })
        .eq("id", id);
      if (error) return { error: error.message };
    }
  }

  revalidateTaskPaths();
  return {};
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
