"use client";

import { useMemo, useState } from "react";
import type { Client, Profile, Task, TaskState } from "@/lib/types/database";
import { nestWorkflowTasks } from "@/lib/utils/tasks";
import { Badge } from "@/components/ui/badge";
import { GateBadge } from "@/components/tasks/workflow-pipeline";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TaskSheet } from "@/components/tasks/task-sheet";

export type TaskWithJoins = Task & {
  assignee: { full_name: string } | null;
  state: TaskState;
  client: { name: string } | null;
};

export function TaskTable({
  tasks,
  states,
  assignables,
  clients,
  canManage,
  currentUserId,
}: {
  tasks: TaskWithJoins[];
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  canManage: boolean;
  currentUserId: string;
}) {
  const [selected, setSelected] = useState<TaskWithJoins | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const nested = useMemo(() => nestWorkflowTasks(tasks), [tasks]);
  const ids = useMemo(() => new Set(tasks.map((t) => t.id)), [tasks]);

  const workflowChildren = useMemo(() => {
    if (!selected) return [];
    const parentId = selected.parent_task_id ?? selected.id;
    return tasks
      .filter((t) => t.parent_task_id === parentId)
      .sort(
        (a, b) =>
          (a.workflow_step_position ?? 0) - (b.workflow_step_position ?? 0)
      );
  }, [selected, tasks]);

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
          {nested.map((t) => {
            const isChild = !!t.parent_task_id && ids.has(t.parent_task_id);
            const muted = isChild && t.workflow_gate === "pending";
            return (
              <TableRow
                key={t.id}
                className={`cursor-pointer ${muted ? "opacity-50" : ""}`}
                onClick={() => setSelected(t)}
              >
                <TableCell className={`font-medium ${isChild ? "pl-8" : ""}`}>
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {isChild && (
                      <span className="text-muted-foreground">↳</span>
                    )}
                    {t.title}
                    {isChild && <GateBadge gate={t.workflow_gate} />}
                  </span>
                </TableCell>
                <TableCell>
                  {t.assignee?.full_name ?? (
                    <span className="text-muted-foreground">Unassigned</span>
                  )}
                </TableCell>
                <TableCell>{t.client?.name ?? "—"}</TableCell>
                <TableCell>
                  <Badge
                    style={{ backgroundColor: t.state.color }}
                    className="text-white"
                  >
                    {t.state.name}
                  </Badge>
                </TableCell>
                <TableCell
                  className={
                    !t.state.is_terminal && t.due_date < today
                      ? "font-medium text-red-600"
                      : ""
                  }
                >
                  {t.due_date}
                </TableCell>
              </TableRow>
            );
          })}
          {nested.length === 0 && (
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
        workflowChildren={workflowChildren}
        states={states}
        assignables={assignables}
        clients={clients}
        canManage={canManage}
        currentUserId={currentUserId}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
