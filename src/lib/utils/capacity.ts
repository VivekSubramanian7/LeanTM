/** Capacity helpers: max open tasks relative to a day (due today + overdue). */

export type CapacityTask = {
  assignee_id: string | null;
  due_date: string;
  is_terminal: boolean;
  id?: string;
};

/**
 * Count unfinished (non-terminal) tasks for an assignee that are due on or
 * before `day` — i.e. due today plus overdue/pending work still open.
 * Future-dated open tasks do not consume capacity for `day`.
 */
export function countUsedToday(
  tasks: CapacityTask[],
  assigneeId: string,
  day: string,
  excludeTaskId?: string
): number {
  return tasks.filter(
    (t) =>
      t.assignee_id === assigneeId &&
      t.due_date <= day &&
      !t.is_terminal &&
      (!excludeTaskId || t.id !== excludeTaskId)
  ).length;
}

/**
 * Remaining slots for the day.
 * null remaining means Unlimited.
 * 0 means at capacity (hide from Available capacity list).
 */
export function remainingCapacity(
  maxTasksPerDay: number | null,
  usedToday: number
): number | null {
  if (maxTasksPerDay == null) return null;
  return Math.max(0, maxTasksPerDay - usedToday);
}

/** True when limited and used >= max (no slots left). */
export function isAtCapacity(
  maxTasksPerDay: number | null,
  usedToday: number
): boolean {
  if (maxTasksPerDay == null) return false;
  return usedToday >= maxTasksPerDay;
}

/**
 * When org blocks over-limit assigns: error if adding one more task would exceed max.
 * Soft mode (blockOverwork=false) always returns null.
 */
export function assertCanAssign(opts: {
  blockOverwork: boolean;
  maxTasksPerDay: number | null;
  usedToday: number;
  assigneeName: string;
}): string | null {
  if (!opts.blockOverwork) return null;
  if (opts.maxTasksPerDay == null) return null;
  if (opts.usedToday < opts.maxTasksPerDay) return null;
  return `${opts.assigneeName} has no capacity left today (max ${opts.maxTasksPerDay}). Choose someone with capacity, or raise their limit in Setting.`;
}

export type AvailableCapacityRow = {
  profileId: string;
  fullName: string;
  remaining: number | null; // null = Unlimited
};

/** Members with room left today; omit at-capacity (remaining === 0). */
export function buildAvailableCapacityRows(
  members: {
    id: string;
    full_name: string;
    is_active: boolean;
    max_tasks_per_day: number | null;
  }[],
  tasks: CapacityTask[],
  day: string
): AvailableCapacityRow[] {
  const rows: AvailableCapacityRow[] = [];
  for (const m of members) {
    if (!m.is_active) continue;
    const used = countUsedToday(tasks, m.id, day);
    const remaining = remainingCapacity(m.max_tasks_per_day, used);
    if (remaining === 0) continue;
    rows.push({
      profileId: m.id,
      fullName: m.full_name,
      remaining,
    });
  }
  rows.sort((a, b) => {
    if (a.remaining === null && b.remaining === null)
      return a.fullName.localeCompare(b.fullName);
    if (a.remaining === null) return 1;
    if (b.remaining === null) return -1;
    if (a.remaining !== b.remaining) return a.remaining - b.remaining;
    return a.fullName.localeCompare(b.fullName);
  });
  return rows;
}
