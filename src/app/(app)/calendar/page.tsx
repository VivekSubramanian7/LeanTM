import Link from "next/link";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  parse,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getOrgTaskLookups } from "@/lib/data/org-lookups";
import { canManageTasks } from "@/lib/utils/permissions";
import { CalendarBoard } from "@/components/calendar/calendar-board";
import { TASK_SELECT, type TaskWithJoins } from "@/lib/data/task-select";
import type { Profile, WorkflowStep } from "@/lib/types/database";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const monthDate = params.month
    ? parse(params.month, "yyyy-MM", new Date())
    : new Date();
  const gridStart = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 });

  const [{ data: monthTasks }, lookups] = await Promise.all([
    supabase
      .from("tasks")
      .select(TASK_SELECT)
      .is("parent_task_id", null)
      .gte("due_date", format(gridStart, "yyyy-MM-dd"))
      .lte("due_date", format(gridEnd, "yyyy-MM-dd")),
    getOrgTaskLookups(profile.org_id),
  ]);

  const tasks = (monthTasks ?? []) as unknown as TaskWithJoins[];
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const prev = format(addMonths(monthDate, -1), "yyyy-MM");
  const next = format(addMonths(monthDate, 1), "yyyy-MM");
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
        <h1 className="text-2xl font-semibold">
          {format(monthDate, "MMMM yyyy")}
        </h1>
        <div className="flex gap-2">
          <Link
            href={`/calendar?month=${prev}`}
            className="inline-flex h-7 items-center rounded-lg border border-border bg-background px-2.5 text-[0.8rem] hover:bg-muted"
          >
            ← Prev
          </Link>
          <Link
            href={`/calendar?month=${format(new Date(), "yyyy-MM")}`}
            className="inline-flex h-7 items-center rounded-lg border border-border bg-background px-2.5 text-[0.8rem] hover:bg-muted"
          >
            Today
          </Link>
          <Link
            href={`/calendar?month=${next}`}
            className="inline-flex h-7 items-center rounded-lg border border-border bg-background px-2.5 text-[0.8rem] hover:bg-muted"
          >
            Next →
          </Link>
        </div>
      </div>
      <CalendarBoard
        days={days}
        monthDate={monthDate}
        tasks={tasks}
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
