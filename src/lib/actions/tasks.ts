"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { canManageTasks, canAssignTo } from "@/lib/utils/permissions";
import { calcStepDueDate } from "@/lib/utils/dates";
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
  // Children start unassigned — the responsible team's admin assigns them.
  if (d.workflowId) {
    const { data: steps } = await supabase
      .from("workflow_steps")
      .select("*")
      .eq("workflow_id", d.workflowId)
      .order("position");
    if (steps && steps.length > 0) {
      const children = (steps as WorkflowStep[]).map((s) => ({
        org_id: profile.org_id,
        title: `${d.title} — ${s.title}`,
        created_by: profile.id,
        state_id: d.stateId,
        client_id: d.clientId || null,
        due_date: calcStepDueDate(d.dueDate, s.due_date_offset_days),
        workflow_id: d.workflowId,
        parent_task_id: task.id,
        workflow_step_position: s.position,
      }));
      const { error: childErr } = await supabase.from("tasks").insert(children);
      if (childErr) return { error: childErr.message };
    }
  }

  revalidatePath("/tasks");
  revalidatePath("/calendar");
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
  revalidatePath("/tasks");
  revalidatePath("/calendar");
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
    .select("id, assignee_id")
    .eq("id", taskId)
    .single();
  if (!task) return { error: "Task not found" };
  // Members may ONLY change state, and only on tasks assigned to them.
  if (profile.role === "member" && task.assignee_id !== profile.id) {
    return { error: "You can only update your own tasks" };
  }

  const { error } = await supabase
    .from("tasks")
    .update({ state_id: stateId })
    .eq("id", taskId);
  if (error) return { error: error.message };
  revalidatePath("/tasks");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  return {};
}

export async function deleteTask(taskId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) return { error: error.message };
  revalidatePath("/tasks");
  revalidatePath("/calendar");
  return {};
}
