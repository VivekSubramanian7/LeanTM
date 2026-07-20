"use client";

import { useState } from "react";
import type { Client, Profile, Task, TaskState } from "@/lib/types/database";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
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
          {tasks.map((t) => (
            <TableRow
              key={t.id}
              className="cursor-pointer"
              onClick={() => setSelected(t)}
            >
              <TableCell className="font-medium">
                {t.parent_task_id && <span className="mr-1 text-muted-foreground">↳</span>}
                {t.title}
              </TableCell>
              <TableCell>{t.assignee?.full_name ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
              <TableCell>{t.client?.name ?? "—"}</TableCell>
              <TableCell>
                <Badge style={{ backgroundColor: t.state.color }} className="text-white">
                  {t.state.name}
                </Badge>
              </TableCell>
              <TableCell className={!t.state.is_terminal && t.due_date < today ? "text-red-600 font-medium" : ""}>
                {t.due_date}
              </TableCell>
            </TableRow>
          ))}
          {tasks.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground">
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
        onClose={() => setSelected(null)}
      />
    </>
  );
}
