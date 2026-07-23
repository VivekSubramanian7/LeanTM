"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { extractText, getDocumentProxy } from "unpdf";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { revalidateOrgLookups } from "@/lib/data/org-lookups";
import { canManageTasks } from "@/lib/utils/permissions";
import {
  extractClientNameFromOnboardingText,
  formatOnboardingDocument,
  joinPdfPageText,
  parseOnboardingDocument,
} from "@/lib/utils/onboarding-pdf";
import type { ActionState } from "@/lib/actions/auth";

const clientSchema = z.object({
  name: z.string().min(1, "Client name is required"),
  contactEmail: z.string().email().optional().or(z.literal("")),
  adminId: z.string().uuid().optional().or(z.literal("")),
  definitionOfDone: z.string().optional(),
  onboardingBrief: z.string().optional(),
});

const updateSchema = clientSchema.extend({
  clientId: z.string().uuid(),
});

async function resolveClientAdminId(
  orgId: string,
  adminId: string | null | undefined
): Promise<{ adminId: string | null; error?: string }> {
  if (!adminId) return { adminId: null };
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, role, org_id, is_active")
    .eq("id", adminId)
    .maybeSingle();
  if (!data || data.org_id !== orgId || !data.is_active) {
    return { adminId: null, error: "Choose a valid admin from your org" };
  }
  if (data.role !== "admin" && data.role !== "founder") {
    return { adminId: null, error: "Client admin must be an admin or founder" };
  }
  return { adminId: data.id };
}

export type ParseOnboardingPdfResult = {
  error?: string;
  brief?: string;
  suggestedName?: string | null;
};

/** Optional step: extract onboarding PDF text into the client brief. */
export async function parseOnboardingPdf(
  formData: FormData
): Promise<ParseOnboardingPdfResult> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a PDF file" };
  }
  if (
    !file.name.toLowerCase().endsWith(".pdf") &&
    file.type !== "application/pdf"
  ) {
    return { error: "Upload a PDF onboarding document" };
  }
  if (file.size > 8 * 1024 * 1024) {
    return { error: "PDF is too large (max 8MB)" };
  }

  try {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const pdf = await getDocumentProxy(buffer);
    // mergePages:true collapses the form into one line and destroys structure
    const { text } = await extractText(pdf, { mergePages: false });
    const textBlob = joinPdfPageText(text);
    const doc = parseOnboardingDocument(textBlob);
    const brief = formatOnboardingDocument(doc);
    if (!brief || doc.sections.length === 0) {
      return { error: "No structured onboarding content found in this PDF" };
    }

    return {
      brief,
      suggestedName:
        doc.clientName ?? extractClientNameFromOnboardingText(textBlob),
    };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Failed to read PDF",
    };
  }
}

export async function createClientRecord(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const admin = await resolveClientAdminId(
    profile.org_id,
    parsed.data.adminId || null
  );
  if (admin.error) return { error: admin.error };

  const supabase = await createClient();
  const { error } = await supabase.from("clients").insert({
    org_id: profile.org_id,
    name: parsed.data.name,
    contact_email: parsed.data.contactEmail || null,
    admin_id: admin.adminId,
    definition_of_done: parsed.data.definitionOfDone?.trim() || null,
    onboarding_brief: parsed.data.onboardingBrief?.trim() || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/clients");
  revalidateOrgLookups(profile.org_id);
  return { message: "Client added" };
}

export async function updateClientRecord(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const admin = await resolveClientAdminId(
    profile.org_id,
    parsed.data.adminId || null
  );
  if (admin.error) return { error: admin.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({
      name: parsed.data.name,
      contact_email: parsed.data.contactEmail || null,
      admin_id: admin.adminId,
      definition_of_done: parsed.data.definitionOfDone?.trim() || null,
      onboarding_brief: parsed.data.onboardingBrief?.trim() || null,
    })
    .eq("id", parsed.data.clientId);
  if (error) return { error: error.message };
  revalidatePath("/clients");
  revalidateOrgLookups(profile.org_id);
  return {};
}

export async function deleteClientRecord(clientId: string): Promise<ActionState> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };
  const supabase = await createClient();
  const { error } = await supabase.from("clients").delete().eq("id", clientId);
  if (error) return { error: error.message };
  revalidatePath("/clients");
  revalidateOrgLookups(profile.org_id);
  return {};
}
