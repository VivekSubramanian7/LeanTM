import { unstable_cache, updateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Client,
  Profile,
  TaskState,
  Team,
  Workflow,
  WorkflowStep,
} from "@/lib/types/database";

export type WorkflowWithSteps = Workflow & { steps: WorkflowStep[] };

export type OrgTaskLookups = {
  states: TaskState[];
  profiles: Profile[];
  clients: Client[];
  workflows: WorkflowWithSteps[];
  teams: Team[];
  teamNameById: Record<string, string>;
};

const lookupsInflight = new Map<string, Promise<OrgTaskLookups>>();

async function fetchOrgTaskLookups(orgId: string): Promise<OrgTaskLookups> {
  const admin = createAdminClient();
  const [states, profiles, clients, workflows, steps, teams] = await Promise.all([
    admin
      .from("task_states")
      .select("*")
      .eq("org_id", orgId)
      .order("position"),
    admin
      .from("profiles")
      .select("*")
      .eq("org_id", orgId)
      .eq("is_active", true),
    admin.from("clients").select("*").eq("org_id", orgId).order("name"),
    admin.from("workflows").select("*").eq("org_id", orgId).order("name"),
    admin.from("workflow_steps").select("*").order("position"),
    admin.from("teams").select("*").eq("org_id", orgId).order("name"),
  ]);
  const allSteps = (steps.data ?? []) as WorkflowStep[];
  const teamList = (teams.data ?? []) as Team[];
  const teamNameById: Record<string, string> = {};
  for (const t of teamList) teamNameById[t.id] = t.name;
  const workflowsWithSteps: WorkflowWithSteps[] = (
    (workflows.data ?? []) as Workflow[]
  ).map((w) => ({
    ...w,
    steps: allSteps.filter((s) => s.workflow_id === w.id),
  }));
  return {
    states: (states.data ?? []) as TaskState[],
    profiles: (profiles.data ?? []) as Profile[],
    clients: (clients.data ?? []) as Client[],
    workflows: workflowsWithSteps,
    teams: teamList,
    teamNameById,
  };
}

/** Cached org reference data for the tasks page (60s TTL + in-flight dedupe). */
export function getOrgTaskLookups(orgId: string): Promise<OrgTaskLookups> {
  const pending = lookupsInflight.get(orgId);
  if (pending) return pending;

  const load = unstable_cache(
    () => fetchOrgTaskLookups(orgId),
    [`org-task-lookups-v3-${orgId}`],
    { revalidate: 60, tags: [`org-lookups-${orgId}`] }
  )().finally(() => {
    lookupsInflight.delete(orgId);
  });

  lookupsInflight.set(orgId, load);
  return load;
}

export function revalidateOrgLookups(orgId: string) {
  updateTag(`org-lookups-${orgId}`);
}
