import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isDevSkipInviteEmail } from "@/lib/dev-flags";
import { InviteForm } from "@/components/settings/invite-form";
import { MemberRow } from "@/components/settings/member-row";
import type { Invitation, Profile } from "@/lib/types/database";

export default async function MembersPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();
  const skipEmail = isDevSkipInviteEmail();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const [{ data: profiles }, { data: invitations }] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at"),
    supabase
      .from("invitations")
      .select("*")
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString()),
  ]);

  const all = (profiles ?? []) as Profile[];
  const admins = all.filter((p) => p.role === "admin" && p.is_active);
  const visible =
    profile.role === "founder"
      ? all
      : all.filter((p) => p.admin_id === profile.id || p.id === profile.id);
  const nameOf = (id: string | null) =>
    all.find((p) => p.id === id)?.full_name ?? null;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Team Members</h1>
      <InviteForm actorRole={profile.role} admins={admins} />
      <div className="space-y-2">
        {visible.map((m) => (
          <MemberRow
            key={m.id}
            member={m}
            adminName={nameOf(m.admin_id)}
            canManage={
              m.id !== profile.id &&
              (profile.role === "founder" || m.admin_id === profile.id)
            }
          />
        ))}
      </div>
      {(invitations ?? []).length > 0 && (
        <div>
          <h2 className="mb-2 text-lg font-medium">Pending invitations</h2>
          <div className="space-y-2">
            {((invitations ?? []) as Invitation[]).map((i) => {
              const acceptUrl = `${siteUrl}/accept-invite?token=${i.token}`;
              return (
                <div
                  key={i.id}
                  className="space-y-1 rounded-md border p-3 text-sm text-muted-foreground"
                >
                  <p>
                    {i.email} — invited as {i.role}
                  </p>
                  {skipEmail && (
                    <p className="break-all text-xs">
                      Dev accept link:{" "}
                      <a className="underline" href={acceptUrl}>
                        {acceptUrl}
                      </a>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
