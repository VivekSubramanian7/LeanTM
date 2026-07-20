import { unstable_cache, updateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Client, Profile, TaskState, Workflow } from "@/lib/types/database";

export type OrgTaskLookups = {
  states: TaskState[];
  profiles: Profile[];
  clients: Client[];
  workflows: Workflow[];
};

const lookupsInflight = new Map<string, Promise<OrgTaskLookups>>();

async function fetchOrgTaskLookups(orgId: string): Promise<OrgTaskLookups> {
  const admin = createAdminClient();
  const [states, profiles, clients, workflows] = await Promise.all([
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
  ]);
  return {
    states: (states.data ?? []) as TaskState[],
    profiles: (profiles.data ?? []) as Profile[],
    clients: (clients.data ?? []) as Client[],
    workflows: (workflows.data ?? []) as Workflow[],
  };
}

/** Cached org reference data for the tasks page (60s TTL + in-flight dedupe). */
export function getOrgTaskLookups(orgId: string): Promise<OrgTaskLookups> {
  const pending = lookupsInflight.get(orgId);
  if (pending) return pending;

  const load = unstable_cache(
    () => fetchOrgTaskLookups(orgId),
    [`org-task-lookups-v1-${orgId}`],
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
