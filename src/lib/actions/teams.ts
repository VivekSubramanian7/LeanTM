"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import type { ActionState } from "@/lib/actions/auth";

export async function createTeam(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") return { error: "Only the founder can manage teams" };
  const parsed = z.object({ name: z.string().min(1) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Team name is required" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("teams")
    .insert({ org_id: profile.org_id, name: parsed.data.name });
  if (error) return { error: error.message };
  revalidatePath("/settings/teams");
  return {};
}

export async function deleteTeam(teamId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("teams").delete().eq("id", teamId);
  if (error) return { error: error.message };
  revalidatePath("/settings/teams");
  return {};
}

export async function addTeamMember(
  teamId: string,
  profileId: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("team_members")
    .insert({ team_id: teamId, profile_id: profileId });
  if (error) return { error: error.message };
  revalidatePath("/settings/teams");
  return {};
}

export async function removeTeamMember(
  teamId: string,
  profileId: string
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (profile.role !== "founder") return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("team_members")
    .delete()
    .eq("team_id", teamId)
    .eq("profile_id", profileId);
  if (error) return { error: error.message };
  revalidatePath("/settings/teams");
  return {};
}
