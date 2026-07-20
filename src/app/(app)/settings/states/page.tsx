import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StateForm } from "@/components/settings/state-form";
import { StateRow } from "@/components/settings/state-row";
import type { TaskState } from "@/lib/types/database";

export default async function StatesPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();
  const { data: states } = await supabase
    .from("task_states")
    .select("*")
    .order("position");

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Task states</h1>
      <StateForm />
      <div className="space-y-2">
        {(states as TaskState[] | null)?.map((s) => (
          <StateRow key={s.id} state={s} />
        ))}
      </div>
    </div>
  );
}
