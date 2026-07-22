"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { revalidateOrgLookups } from "@/lib/data/org-lookups";
import { canManageTasks } from "@/lib/utils/permissions";
import type { ActionState } from "@/lib/actions/auth";

const stepSchema = z.object({
  title: z.string().min(1),
  assigneeTeamId: z.string().uuid().nullable(),
  offsetDays: z.number().int().min(-365).max(365),
});

const workflowSchema = z.object({
  name: z.string().min(1, "Workflow name is required"),
  steps: z.string().transform((s, ctx) => {
    try {
      const parsed = z.array(stepSchema).min(1).parse(JSON.parse(s));
      return parsed;
    } catch {
      ctx.addIssue({ code: "custom", message: "Add at least one valid step" });
      return z.NEVER;
    }
  }),
});

export async function createWorkflow(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = workflowSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: workflow, error } = await supabase
    .from("workflows")
    .insert({ org_id: profile.org_id, name: parsed.data.name, created_by: profile.id })
    .select()
    .single();
  if (error) return { error: error.message };

  const rows = parsed.data.steps.map((s, i) => ({
    workflow_id: workflow.id,
    position: i,
    title: s.title,
    assignee_team_id: s.assigneeTeamId,
    due_date_offset_days: s.offsetDays,
  }));
  const { error: stepErr } = await supabase.from("workflow_steps").insert(rows);
  if (stepErr) return { error: stepErr.message };

  revalidatePath("/settings/workflows");
  revalidateOrgLookups(profile.org_id);
  return {};
}

export async function deleteWorkflow(workflowId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("workflows").delete().eq("id", workflowId);
  if (error) return { error: error.message };
  revalidatePath("/settings/workflows");
  revalidateOrgLookups(profile.org_id);
  return {};
}
