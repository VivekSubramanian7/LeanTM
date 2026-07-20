import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ClientForm } from "@/components/settings/client-form";
import { ClientRow } from "@/components/settings/client-row";
import type { Client } from "@/lib/types/database";

export default async function ClientsPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();
  const { data: clients } = await supabase
    .from("clients")
    .select("*")
    .order("name");

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Clients</h1>
      <ClientForm />
      <div className="space-y-2">
        {((clients ?? []) as Client[]).map((c) => (
          <ClientRow key={c.id} client={c} />
        ))}
      </div>
    </div>
  );
}
