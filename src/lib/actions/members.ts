"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile, invalidateProfileCache } from "@/lib/auth";
import { revalidateOrgLookups } from "@/lib/data/org-lookups";
import type { ActionState } from "@/lib/actions/auth";

export async function setMemberActive(
  profileId: string,
  isActive: boolean
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role === "member") return { error: "Not allowed" };
  if (profileId === profile.id) return { error: "You cannot deactivate yourself" };

  const supabase = await createClient();
  // RLS restricts admins to their own members; founders to their org.
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: isActive })
    .eq("id", profileId);
  if (error) return { error: error.message };
  revalidatePath("/settings/members");
  revalidateOrgLookups(profile.org_id);
  invalidateProfileCache(profileId);
  return {};
}
