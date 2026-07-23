import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ClientForm } from "@/components/settings/client-form";
import { ClientRow } from "@/components/settings/client-row";
import type { Client, Profile } from "@/lib/types/database";

export default async function ClientsPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();
  const [{ data: clients }, { data: profiles }] = await Promise.all([
    supabase.from("clients").select("*").order("name"),
    supabase
      .from("profiles")
      .select("id, full_name, role, is_active")
      .in("role", ["admin", "founder"])
      .eq("is_active", true)
      .order("full_name"),
  ]);

  const admins = (profiles ?? []) as Pick<
    Profile,
    "id" | "full_name" | "role"
  >[];
  const nameOf = (id: string | null) =>
    (id && admins.find((a) => a.id === id)?.full_name) || null;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Clients</h1>
      <p className="text-sm text-muted-foreground">
        Optionally assign an admin to each client. Import an onboarding PDF when
        adding a client. Set definition of done so new tasks for that client get
        a checklist assignees can check off.
      </p>
      <ClientForm admins={admins} />
      <div className="space-y-2">
        {((clients ?? []) as Client[]).map((c) => (
          <ClientRow
            key={c.id}
            client={c}
            admins={admins}
            adminName={nameOf(c.admin_id)}
          />
        ))}
      </div>
    </div>
  );
}
