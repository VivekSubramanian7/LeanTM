import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canManageTasks } from "@/lib/utils/permissions";
import { TaskFilters } from "@/components/tasks/task-filters";
import { TaskTable, type TaskWithJoins } from "@/components/tasks/task-table";
import { NewTaskDialog } from "@/components/tasks/new-task-dialog";
import type { Client, Profile, TaskState, Workflow } from "@/lib/types/database";

export const TASK_SELECT =
  "*, assignee:profiles!tasks_assignee_id_fkey(full_name), state:task_states(*), client:clients(name)";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; assignee?: string; client?: string }>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  let query = supabase.from("tasks").select(TASK_SELECT).order("due_date");
  if (params.state) query = query.eq("state_id", params.state);
  if (params.assignee) query = query.eq("assignee_id", params.assignee);
  if (params.client) query = query.eq("client_id", params.client);

  const [{ data: tasks }, { data: states }, { data: profiles }, { data: clients }, { data: workflows }] =
    await Promise.all([
      query,
      supabase.from("task_states").select("*").order("position"),
      supabase.from("profiles").select("*").eq("is_active", true),
      supabase.from("clients").select("*").order("name"),
      supabase.from("workflows").select("*").order("name"),
    ]);

  const manage = canManageTasks(profile.role);
  const assignables = ((profiles ?? []) as Profile[]).filter((p) =>
    profile.role === "founder"
      ? true
      : p.id === profile.id || p.admin_id === profile.id
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Tasks</h1>
        {manage && (
          <NewTaskDialog
            states={(states ?? []) as TaskState[]}
            assignables={assignables}
            clients={(clients ?? []) as Client[]}
            workflows={(workflows ?? []) as Workflow[]}
          />
        )}
      </div>
      <TaskFilters
        states={(states ?? []) as TaskState[]}
        profiles={(profiles ?? []) as Profile[]}
        clients={(clients ?? []) as Client[]}
      />
      <TaskTable
        tasks={(tasks ?? []) as unknown as TaskWithJoins[]}
        states={(states ?? []) as TaskState[]}
        assignables={assignables}
        clients={(clients ?? []) as Client[]}
        canManage={manage}
        currentUserId={profile.id}
      />
    </div>
  );
}
