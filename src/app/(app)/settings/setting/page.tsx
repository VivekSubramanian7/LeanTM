import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  CapacityPolicyToggle,
  MemberCapacityRow,
} from "@/components/settings/well-settings";
import type { Organization, Profile } from "@/lib/types/database";

export default async function SettingPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();

  const [{ data: org }, { data: profiles }] = await Promise.all([
    supabase
      .from("organizations")
      .select("*")
      .eq("id", profile.org_id)
      .single(),
    supabase.from("profiles").select("*").order("full_name"),
  ]);

  const all = (profiles ?? []) as Profile[];
  const visible = (
    profile.role === "founder"
      ? all
      : all.filter((p) => p.admin_id === profile.id || p.id === profile.id)
  ).filter((p) => p.is_active);

  const organization = org as Organization | null;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Capacity</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Set how many tasks each person can have due per day, and whether
          assigning is allowed once they are full.
        </p>
      </div>
      <CapacityPolicyToggle
        blockOverwork={organization?.capacity_block_overwork ?? false}
        canEdit={profile.role === "founder"}
      />
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Daily capacity per person</h2>
        <div className="space-y-2">
          {visible.map((m) => (
            <MemberCapacityRow key={m.id} member={m} />
          ))}
          {visible.length === 0 && (
            <p className="text-sm text-muted-foreground">No active members</p>
          )}
        </div>
      </section>
    </div>
  );
}
