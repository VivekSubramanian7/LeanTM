"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { revalidateOrgLookups } from "@/lib/data/org-lookups";
import { canManageTasks } from "@/lib/utils/permissions";
import type { ActionState } from "@/lib/actions/auth";
import type { TaskState } from "@/lib/types/database";

const stateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a color"),
  isTerminal: z.coerce.boolean().optional(),
});

export async function createState(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = stateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: last } = await supabase
    .from("task_states")
    .select("position")
    .eq("org_id", profile.org_id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await supabase.from("task_states").insert({
    org_id: profile.org_id,
    name: parsed.data.name,
    color: parsed.data.color,
    is_terminal: parsed.data.isTerminal ?? false,
    position: (last?.position ?? -1) + 1,
  });
  if (error) return { error: error.message };
  revalidatePath("/settings/states");
  revalidateOrgLookups(profile.org_id);
  return {};
}

export async function deleteState(stateId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();

  const { count } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("state_id", stateId);
  if (count && count > 0)
    return { error: "Cannot delete a state that tasks are using" };

  const { error } = await supabase.from("task_states").delete().eq("id", stateId);
  if (error) return { error: error.message };
  revalidatePath("/settings/states");
  revalidateOrgLookups(profile.org_id);
  return {};
}

export async function moveState(
  stateId: string,
  direction: "up" | "down"
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();

  const { data: states } = await supabase
    .from("task_states")
    .select("*")
    .eq("org_id", profile.org_id)
    .order("position");
  if (!states) return { error: "Not found" };

  const idx = states.findIndex((s: TaskState) => s.id === stateId);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= states.length) return {};

  const a = states[idx];
  const b = states[swapIdx];
  await supabase.from("task_states").update({ position: b.position }).eq("id", a.id);
  await supabase.from("task_states").update({ position: a.position }).eq("id", b.id);
  revalidatePath("/settings/states");
  revalidateOrgLookups(profile.org_id);
  return {};
}
