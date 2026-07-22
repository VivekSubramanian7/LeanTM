"use client";

import { useMemo, useState } from "react";
import { format, isSameMonth } from "date-fns";
import type { Client, Profile, TaskState, WorkflowStep } from "@/lib/types/database";
import type { TaskWithJoins } from "@/lib/data/task-select";
import { resolveTaskStatusLabel } from "@/lib/data/task-select";
import { TaskSheet } from "@/components/tasks/task-sheet";

export function CalendarBoard({
  days,
  monthDate,
  tasks,
  states,
  assignables,
  clients,
  canManage,
  currentUserId,
  workflowSteps,
  teamNameById,
}: {
  days: Date[];
  monthDate: Date;
  tasks: TaskWithJoins[];
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  canManage: boolean;
  currentUserId: string;
  workflowSteps?: WorkflowStep[];
  teamNameById?: Record<string, string>;
}) {
  const [selected, setSelected] = useState<TaskWithJoins | null>(null);

  const flat = useMemo(
    () => tasks.filter((t) => !t.parent_task_id),
    [tasks]
  );

  const byDate = useMemo(() => {
    const map = new Map<string, TaskWithJoins[]>();
    for (const t of flat) {
      if (!t.due_date) continue;
      const list = map.get(t.due_date) ?? [];
      list.push(t);
      map.set(t.due_date, list);
    }
    return map;
  }, [flat]);

  return (
    <>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border bg-border">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="bg-muted p-2 text-center text-xs font-medium">
            {d}
          </div>
        ))}
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const dayTasks = byDate.get(key) ?? [];
          return (
            <div
              key={key}
              className={`min-h-24 bg-background p-1 ${
                isSameMonth(day, monthDate) ? "" : "opacity-40"
              }`}
            >
              <p className="mb-1 text-xs text-muted-foreground">
                {format(day, "d")}
              </p>
              <div className="space-y-1">
                {dayTasks.slice(0, 3).map((t) => {
                  const clientLabel = t.client?.name?.trim() || null;
                  const tip = clientLabel
                    ? `${clientLabel} — ${t.title}`
                    : t.title;
                  const status = resolveTaskStatusLabel(t, states);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelected(t)}
                      className="block w-full space-y-0.5 rounded px-1 py-0.5 text-left text-xs text-white"
                      style={{
                        backgroundColor: status?.color ?? "#6b7280",
                      }}
                      title={tip}
                    >
                      {clientLabel && (
                        <span className="block truncate rounded bg-black/25 px-1 text-[10px] font-medium leading-4">
                          {clientLabel}
                        </span>
                      )}
                      <span className="block truncate leading-4">{t.title}</span>
                    </button>
                  );
                })}
                {dayTasks.length > 3 && (
                  <p className="text-xs text-muted-foreground">
                    +{dayTasks.length - 3} more
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <TaskSheet
        task={selected}
        states={states}
        assignables={assignables}
        clients={clients}
        canManage={canManage}
        currentUserId={currentUserId}
        workflowSteps={workflowSteps}
        teamNameById={teamNameById}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
