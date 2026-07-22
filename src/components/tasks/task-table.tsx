"use client";

import { useMemo, useState } from "react";
import type { Client, Profile, TaskState, WorkflowStep } from "@/lib/types/database";
import { flatRootTasks } from "@/lib/utils/tasks";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TaskSheet } from "@/components/tasks/task-sheet";
import type { TaskWithJoins } from "@/lib/data/task-select";
import { resolveTaskStatusLabel } from "@/lib/data/task-select";

export type { TaskWithJoins } from "@/lib/data/task-select";

export function TaskTable({
  tasks,
  states,
  assignables,
  clients,
  canManage,
  currentUserId,
  workflowSteps,
  teamNameById,
}: {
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
  const today = new Date().toISOString().slice(0, 10);

  const flat = useMemo(() => flatRootTasks(tasks), [tasks]);

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Assignee</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>State</TableHead>
            <TableHead>Due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {flat.map((t) => {
            const status = resolveTaskStatusLabel(t, states);
            const stageDue = t.task_stages?.find(
              (s) => s.workflow_step_id === t.current_step_id
            )?.due_date;
            const displayDue = stageDue ?? t.due_date;
            return (
              <TableRow
                key={t.id}
                className="cursor-pointer"
                onClick={() => setSelected(t)}
              >
                <TableCell className="font-medium">{t.title}</TableCell>
                <TableCell>
                  {t.assignee?.full_name ?? (
                    <span className="text-muted-foreground">Unassigned</span>
                  )}
                </TableCell>
                <TableCell>{t.client?.name ?? "—"}</TableCell>
                <TableCell>
                  {status ? (
                    <Badge
                      style={{ backgroundColor: status.color }}
                      className="text-white"
                    >
                      {status.name}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell
                  className={
                    status && !status.isTerminal && displayDue < today
                      ? "font-medium text-red-600"
                      : ""
                  }
                  title={
                    stageDue && stageDue !== t.due_date
                      ? `Stage due ${stageDue} · Task due ${t.due_date}`
                      : undefined
                  }
                >
                  {displayDue}
                </TableCell>
              </TableRow>
            );
          })}
          {flat.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={5}
                className="text-center text-muted-foreground"
              >
                No tasks found
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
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
