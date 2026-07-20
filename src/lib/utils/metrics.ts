import { endOfDay, isAfter, parseISO } from "date-fns";

export interface MetricTask {
  assignee_id: string | null;
  due_date: string; // yyyy-MM-dd
  completed_at: string | null;
  is_terminal: boolean;
}

export interface Kpis {
  total: number;
  completed: number;
  overdue: number;
  onTimeRate: number | null; // null when nothing completed
}

export interface MemberMetrics extends Kpis {
  assigneeId: string;
}

function isOverdue(t: MetricTask, now: Date): boolean {
  return !t.is_terminal && isAfter(now, endOfDay(parseISO(t.due_date)));
}

function isOnTime(t: MetricTask): boolean {
  return (
    t.completed_at !== null &&
    !isAfter(parseISO(t.completed_at), endOfDay(parseISO(t.due_date)))
  );
}

export function computeKpis(tasks: MetricTask[], now: Date): Kpis {
  const completedTasks = tasks.filter((t) => t.is_terminal);
  const onTime = completedTasks.filter(isOnTime).length;
  return {
    total: tasks.length,
    completed: completedTasks.length,
    overdue: tasks.filter((t) => isOverdue(t, now)).length,
    onTimeRate: completedTasks.length ? onTime / completedTasks.length : null,
  };
}

export function computeMemberMetrics(tasks: MetricTask[], now: Date): MemberMetrics[] {
  const byAssignee = new Map<string, MetricTask[]>();
  for (const t of tasks) {
    if (!t.assignee_id) continue;
    const list = byAssignee.get(t.assignee_id) ?? [];
    list.push(t);
    byAssignee.set(t.assignee_id, list);
  }
  return [...byAssignee.entries()].map(([assigneeId, list]) => ({
    assigneeId,
    ...computeKpis(list, now),
  }));
}
