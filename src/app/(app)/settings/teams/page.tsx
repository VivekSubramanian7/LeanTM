import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TeamForm } from "@/components/settings/team-form";
import { TeamCard } from "@/components/settings/team-card";
import type { Profile, Team } from "@/lib/types/database";

export default async function TeamsPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder"]);
  const supabase = await createClient();

  const [{ data: teams }, { data: profiles }, { data: memberships }] =
    await Promise.all([
      supabase.from("teams").select("*").order("created_at"),
      supabase.from("profiles").select("*").eq("is_active", true),
      supabase.from("team_members").select("*"),
    ]);

  const allProfiles = (profiles ?? []) as Profile[];
  const links = (memberships ?? []) as { team_id: string; profile_id: string }[];

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Departments</h1>
      <TeamForm />
      <div className="space-y-4">
        {((teams ?? []) as Team[]).map((team) => {
          const memberIds = new Set(
            links.filter((l) => l.team_id === team.id).map((l) => l.profile_id)
          );
          return (
            <TeamCard
              key={team.id}
              team={team}
              members={allProfiles.filter((p) => memberIds.has(p.id))}
              candidates={allProfiles.filter((p) => !memberIds.has(p.id))}
            />
          );
        })}
      </div>
    </div>
  );
}
