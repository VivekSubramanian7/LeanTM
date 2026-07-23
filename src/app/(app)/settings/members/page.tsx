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

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Team Members</h1>
      <InviteForm actorRole={profile.role} />
      <div className="space-y-2">
        {all.map((m) => (
          <MemberRow
            key={m.id}
            member={m}
            canManage={
              m.id !== profile.id &&
              (profile.role === "founder" ||
                (profile.role === "admin" && m.role === "member"))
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
