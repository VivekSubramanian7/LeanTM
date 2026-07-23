import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Role } from "@/lib/types/database";

const PROFILE_TTL_MS = 60_000;

/** Process-local profile cache + in-flight dedupe (avoids cold-start stampede). */
const profileMemory = new Map<
  string,
  { profile: Profile; expires: number }
>();
const profileInflight = new Map<string, Promise<Profile | null>>();

async function loadProfileOnce(
  userId: string,
  fetchProfile: () => Promise<Profile | null>
): Promise<Profile | null> {
  const cached = profileMemory.get(userId);
  if (cached && cached.expires > Date.now()) {
    return cached.profile;
  }

  const pending = profileInflight.get(userId);
  if (pending) return pending;

  const load = (async () => {
    const profile = await fetchProfile();
    if (profile) {
      profileMemory.set(userId, {
        profile,
        expires: Date.now() + PROFILE_TTL_MS,
      });
    }
    return profile;
  })().finally(() => {
    profileInflight.delete(userId);
  });

  profileInflight.set(userId, load);
  return load;
}

/**
 * Deduped per request via React cache(). Session from cookies (local);
 * profile row from process memory (60s) with in-flight dedupe.
 */
export const getCurrentProfile = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const profile = await loadProfileOnce(user.id, async () => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    return (data as Profile) ?? null;
  });

  if (!profile || !profile.is_active) {
    // Invited Auth user before password/profile completion → create-password page.
    const inviteToken =
      typeof user.user_metadata?.lean_invite_token === "string"
        ? user.user_metadata.lean_invite_token
        : null;
    if (inviteToken) {
      redirect(`/accept-invite?token=${inviteToken}`);
    }
    if (user.email) {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const admin = createAdminClient();
      const { data: inv } = await admin
        .from("invitations")
        .select("token")
        .ilike("email", user.email)
        .is("accepted_at", null)
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (inv?.token) {
        redirect(`/accept-invite?token=${inv.token}`);
      }
    }
    redirect("/login");
  }
  return profile;
});

export function requireRole(profile: Profile, roles: Role[]): void {
  if (!roles.includes(profile.role)) redirect("/tasks");
}

/** Call after profile mutations so the next request refetches. */
export function invalidateProfileCache(userId: string) {
  profileMemory.delete(userId);
}
