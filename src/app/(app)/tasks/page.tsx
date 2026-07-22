import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getOrgTaskLookups } from "@/lib/data/org-lookups";
import { canManageTasks } from "@/lib/utils/permissions";
import { TaskFilters } from "@/components/tasks/task-filters";
import { TaskTable } from "@/components/tasks/task-table";
import { NewTaskDialog } from "@/components/tasks/new-task-dialog";
import { ImportCalendarDialog } from "@/components/tasks/import-calendar-dialog";
import { TASK_SELECT, type TaskWithJoins } from "@/lib/data/task-select";
import type { Profile, WorkflowStep } from "@/lib/types/database";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; assignee?: string; client?: string }>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  let query = supabase
    .from("tasks")
    .select(TASK_SELECT)
    .is("parent_task_id", null)
    .order("due_date");
  if (params.state) query = query.eq("state_id", params.state);
  if (params.assignee) query = query.eq("assignee_id", params.assignee);
  if (params.client) query = query.eq("client_id", params.client);

  const [{ data: tasks, error: tasksError }, lookups] = await Promise.all([
    query,
    getOrgTaskLookups(profile.org_id),
  ]);

  if (tasksError) {
    console.error("tasks query failed", tasksError);
  }

  const manage = canManageTasks(profile.role);
  const assignables = (lookups.profiles as Profile[]).filter((p) =>
    profile.role === "founder"
      ? true
      : p.id === profile.id || p.admin_id === profile.id
  );
  const workflowSteps: WorkflowStep[] = lookups.workflows.flatMap(
    (w) => w.steps
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Tasks</h1>
        {manage && (
          <div className="flex flex-wrap gap-2">
            <ImportCalendarDialog
              states={lookups.states}
              assignables={assignables}
              clients={lookups.clients}
              workflows={lookups.workflows}
            />
            <NewTaskDialog
              states={lookups.states}
              assignables={assignables}
              clients={lookups.clients}
              workflows={lookups.workflows}
              teamNameById={lookups.teamNameById}
            />
          </div>
        )}
      </div>
      <TaskFilters
        states={lookups.states}
        profiles={lookups.profiles}
        clients={lookups.clients}
      />
      <TaskTable
        tasks={(tasks ?? []) as unknown as TaskWithJoins[]}
        states={lookups.states}
        assignables={assignables}
        clients={lookups.clients}
        canManage={manage}
        currentUserId={profile.id}
        workflowSteps={workflowSteps}
        teamNameById={lookups.teamNameById}
      />
    </div>
  );
}
