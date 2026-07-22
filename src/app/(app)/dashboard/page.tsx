import { getCurrentProfile, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { computeKpis, computeMemberMetrics, type MetricTask } from "@/lib/utils/metrics";
import { buildAvailableCapacityRows } from "@/lib/utils/capacity";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { MemberTable } from "@/components/dashboard/member-table";
import { AvailableCapacity } from "@/components/dashboard/available-capacity";
import type { Profile, Task, TaskState } from "@/lib/types/database";

type DashTask = Task & { state: TaskState | null };

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  requireRole(profile, ["founder", "admin"]);
  const supabase = await createClient();

  const [{ data: tasks }, { data: profiles }] = await Promise.all([
    supabase.from("tasks").select("*, state:task_states(*)").is("parent_task_id", null),
    supabase.from("profiles").select("*"),
  ]);

  const all = (profiles ?? []) as Profile[];
  const scopeIds =
    profile.role === "founder"
      ? new Set(all.map((p) => p.id))
      : new Set(
          all
            .filter((p) => p.admin_id === profile.id || p.id === profile.id)
            .map((p) => p.id)
        );

  const dashTasks = (tasks ?? []) as DashTask[];

  const metricTasks: MetricTask[] = dashTasks
    .filter((t) => t.assignee_id === null || scopeIds.has(t.assignee_id))
    .map((t) => ({
      assignee_id: t.assignee_id,
      due_date: t.due_date,
      completed_at: t.completed_at,
      is_terminal: Boolean(t.state?.is_terminal),
    }));

  const now = new Date();
  const kpis = computeKpis(metricTasks, now);
  const memberRows = computeMemberMetrics(metricTasks, now).filter((r) =>
    scopeIds.has(r.assigneeId)
  );
  const nameOf = (id: string) =>
    all.find((p) => p.id === id)?.full_name ?? "Unknown";

  const today = now.toISOString().slice(0, 10);
  const overdueTasks = dashTasks
    .filter((t) => t.state && !t.state.is_terminal && t.due_date < today)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const capacityTasks = dashTasks.map((t) => ({
    id: t.id,
    assignee_id: t.assignee_id,
    due_date: t.due_date,
    is_terminal: Boolean(t.state?.is_terminal),
  }));
  const capacityMembers = all.filter((p) => scopeIds.has(p.id));
  const available = buildAvailableCapacityRows(
    capacityMembers,
    capacityTasks,
    today
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">
        {profile.role === "founder" ? "Company dashboard" : "Team dashboard"}
      </h1>
      <KpiCards kpis={kpis} />
      <AvailableCapacity rows={available} />
      <section>
        <h2 className="mb-2 text-lg font-medium">Per-member performance</h2>
        <MemberTable rows={memberRows} nameOf={nameOf} />
      </section>
      {overdueTasks.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-medium text-red-600">Overdue tasks</h2>
          <div className="space-y-2">
            {overdueTasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-3 rounded-md border p-3 text-sm"
              >
                <span className="flex-1 font-medium">{t.title}</span>
                <span>{t.assignee_id ? nameOf(t.assignee_id) : "Unassigned"}</span>
                <span className="text-red-600">due {t.due_date}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
