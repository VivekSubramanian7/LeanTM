"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { revalidateOrgLookups } from "@/lib/data/org-lookups";
import { canManageTasks } from "@/lib/utils/permissions";
import type { ActionState } from "@/lib/actions/auth";

const clientSchema = z.object({
  name: z.string().min(1, "Client name is required"),
  contactEmail: z.string().email().optional().or(z.literal("")),
});

export async function createClientRecord(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.from("clients").insert({
    org_id: profile.org_id,
    name: parsed.data.name,
    contact_email: parsed.data.contactEmail || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/settings/clients");
  revalidateOrgLookups(profile.org_id);
  return {};
}

export async function deleteClientRecord(clientId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("clients").delete().eq("id", clientId);
  if (error) return { error: error.message };
  revalidatePath("/settings/clients");
  revalidateOrgLookups(profile.org_id);
  return {};
}
