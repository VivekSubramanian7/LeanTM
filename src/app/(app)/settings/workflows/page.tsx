import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { WorkflowBuilder } from "@/components/workflows/workflow-builder";
import { WorkflowCard } from "@/components/workflows/workflow-card";
import type { Team, Workflow, WorkflowStep } from "@/lib/types/database";

export default async function WorkflowsPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();

  const [{ data: workflows }, { data: steps }, { data: teams }] =
    await Promise.all([
      supabase.from("workflows").select("*").order("name"),
      supabase.from("workflow_steps").select("*").order("position"),
      supabase.from("teams").select("*"),
    ]);

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Workflows</h1>
      <WorkflowBuilder teams={(teams ?? []) as Team[]} />
      <div className="space-y-4">
        {((workflows ?? []) as Workflow[]).map((w) => (
          <WorkflowCard
            key={w.id}
            workflow={w}
            steps={((steps ?? []) as WorkflowStep[]).filter((s) => s.workflow_id === w.id)}
            teams={(teams ?? []) as Team[]}
          />
        ))}
      </div>
    </div>
  );
}
