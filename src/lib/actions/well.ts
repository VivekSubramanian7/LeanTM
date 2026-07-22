"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile, invalidateProfileCache } from "@/lib/auth";
import { revalidateOrgLookups } from "@/lib/data/org-lookups";
import type { ActionState } from "@/lib/actions/auth";

function revalidateWell() {
  revalidatePath("/settings/setting");
  revalidatePath("/dashboard");
}

export async function setCapacityBlockOverwork(
  block: boolean
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") {
    return { error: "Only the founder can change this setting" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({ capacity_block_overwork: block })
    .eq("id", profile.org_id);
  if (error) return { error: error.message };
  revalidateWell();
  return {};
}

export async function setMemberMaxTasksPerDay(
  profileId: string,
  maxTasksPerDay: number | null
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder" && profile.role !== "admin") {
    return { error: "Not allowed" };
  }

  if (
    maxTasksPerDay !== null &&
    (!Number.isInteger(maxTasksPerDay) || maxTasksPerDay < 1)
  ) {
    return { error: "Max tasks due per day must be at least 1, or Unlimited" };
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("profiles")
    .select("id, admin_id, org_id")
    .eq("id", profileId)
    .single();
  if (!target || target.org_id !== profile.org_id) {
    return { error: "Member not found" };
  }

  if (profile.role === "admin") {
    const inScope =
      target.id === profile.id || target.admin_id === profile.id;
    if (!inScope) return { error: "Not allowed" };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ max_tasks_per_day: maxTasksPerDay })
    .eq("id", profileId);
  if (error) return { error: error.message };

  revalidateWell();
  revalidateOrgLookups(profile.org_id);
  invalidateProfileCache(profileId);
  return {};
}
