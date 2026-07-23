"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import type { ActionState } from "@/lib/actions/auth";
import { isDevSkipInviteEmail } from "@/lib/dev-flags";

function acceptInviteUrl(token: string): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return `${site}/accept-invite?token=${token}`;
}

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "member"]),
  adminId: z.string().uuid().optional().or(z.literal("")),
});

export async function inviteUser(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const profile = await getCurrentProfile();
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter a valid email and role" };
  const { email, role } = parsed.data;
  let adminId = parsed.data.adminId || null;

  // Permission rules
  if (profile.role === "member") return { error: "Not allowed" };
  if (profile.role === "admin") {
    if (role !== "member") return { error: "Admins can only invite team members" };
    adminId = profile.id; // members invited by an admin always report to them
  }
  if (profile.role === "founder" && role === "member" && !adminId) {
    return { error: "Choose which admin this member reports to" };
  }
  if (role === "admin") adminId = null;

  const admin = createAdminClient();
  const { data: invitation, error: invErr } = await admin
    .from("invitations")
    .insert({
      org_id: profile.org_id,
      email,
      role,
      invited_by: profile.id,
      admin_id: adminId,
    })
    .select()
    .single();
  if (invErr) return { error: invErr.message };

  const inviteUrl = acceptInviteUrl(invitation.token);
  const skipEmail = isDevSkipInviteEmail();

  if (skipEmail) {
    // Pre-create confirmed Auth user so accept can set password without email.
    const tempPassword = crypto.randomUUID() + "Aa1!";
    const { error: createErr } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
    });
    // Ignore "already registered" — a prior invite may have created the user.
    if (
      createErr &&
      !/already|registered|exists/i.test(createErr.message)
    ) {
      return { error: createErr.message };
    }

    revalidatePath("/settings/members");
    return {
      inviteUrl,
      message:
        "Dev mode: email skipped. Copy the accept link (Incognito) to finish signup.",
    };
  }

  // Land on the client confirm page so hash tokens from invite emails are preserved
  // (a server redirect would drop the #access_token fragment).
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const redirectTo = `${site}/auth/confirm?next=${encodeURIComponent(
    `/accept-invite?token=${invitation.token}`
  )}`;
  const { error: mailErr } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { lean_invite_token: invitation.token },
  });
  if (mailErr) return { error: mailErr.message };

  revalidatePath("/settings/members");
  return {};
}

const acceptSchema = z.object({
  token: z.string().uuid(),
  fullName: z.string().min(2, "Your name is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

async function findAuthUserIdByEmail(
  admin: ReturnType<typeof createAdminClient>,
  email: string
): Promise<string | null> {
  const normalized = email.toLowerCase();
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) return null;
    const match = data.users.find((u) => u.email?.toLowerCase() === normalized);
    if (match) return match.id;
    if (data.users.length < 100) return null;
    page += 1;
  }
}

export async function acceptInvite(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = acceptSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { token, fullName, password } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const admin = createAdminClient();
  const { data: inv } = await admin
    .from("invitations")
    .select("*")
    .eq("token", token)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .single();
  if (!inv) {
    return { error: "This invitation is invalid or has expired." };
  }

  let userId: string;

  if (user) {
    if (inv.email.toLowerCase() !== (user.email ?? "").toLowerCase()) {
      return { error: "This invitation is invalid or has expired." };
    }
    const { error: pwErr } = await supabase.auth.updateUser({ password });
    if (pwErr) return { error: pwErr.message };
    userId = user.id;
  } else {
    // No Auth session yet (email link didn't establish one, or user opened the
    // accept URL directly). Invitation token is the proof — set password via admin.
    let existingId = await findAuthUserIdByEmail(admin, inv.email);
    if (!existingId) {
      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email: inv.email,
          password,
          email_confirm: true,
        });
      if (createErr || !created.user) {
        return { error: createErr?.message ?? "Could not create user" };
      }
      existingId = created.user.id;
    } else {
      const { error: updErr } = await admin.auth.admin.updateUserById(
        existingId,
        { password, email_confirm: true }
      );
      if (updErr) return { error: updErr.message };
    }
    userId = existingId;

    const { error: signErr } = await supabase.auth.signInWithPassword({
      email: inv.email,
      password,
    });
    if (signErr) return { error: signErr.message };
  }

  const { error: profErr } = await admin.from("profiles").insert({
    id: userId,
    org_id: inv.org_id,
    role: inv.role,
    full_name: fullName,
    email: inv.email,
    admin_id: inv.admin_id,
  });
  if (profErr) return { error: profErr.message };

  await admin
    .from("invitations")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", inv.id);

  redirect(inv.role === "member" ? "/tasks" : "/dashboard");
}
