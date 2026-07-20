"use client";

import { useActionState } from "react";
import { changeTaskState, updateTask, deleteTask } from "@/lib/actions/tasks";
import type { ActionState } from "@/lib/actions/auth";
import type { Client, Profile, TaskState } from "@/lib/types/database";
import type { TaskWithJoins } from "@/components/tasks/task-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";

export function TaskSheet({
  task,
  states,
  assignables,
  clients,
  canManage,
  currentUserId,
  onClose,
}: {
  task: TaskWithJoins | null;
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  canManage: boolean;
  currentUserId: string;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateTask,
    {}
  );
  if (!task) return null;
  const canChangeState = canManage || task.assignee_id === currentUserId;

  return (
    <Sheet open={!!task} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{task.title}</SheetTitle>
        </SheetHeader>
        <div className="space-y-4 p-4">
          {/* State selector — the one control members get */}
          <div className="space-y-2">
            <Label>State</Label>
            <select
              className="h-9 w-full rounded-md border px-2 text-sm"
              defaultValue={task.state_id}
              disabled={!canChangeState}
              onChange={async (e) => {
                const res = await changeTaskState(task.id, e.target.value);
                if (res.error) alert(res.error);
                else onClose();
              }}
            >
              {states.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {canManage ? (
            <form action={formAction} className="space-y-4">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="stateId" value={task.state_id} />
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input id="title" name="title" defaultValue={task.title} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" name="description" defaultValue={task.description ?? ""} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="assigneeId">Assignee</Label>
                <select id="assigneeId" name="assigneeId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue={task.assignee_id ?? ""}>
                  <option value="">Unassigned</option>
                  {assignables.map((p) => (
                    <option key={p.id} value={p.id}>{p.full_name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="clientId">Client</Label>
                <select id="clientId" name="clientId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue={task.client_id ?? ""}>
                  <option value="">None</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="dueDate">Due date</Label>
                <Input id="dueDate" name="dueDate" type="date" defaultValue={task.due_date} required />
              </div>
              {state.error && <p className="text-sm text-red-600">{state.error}</p>}
              <div className="flex gap-2">
                <Button type="submit" disabled={pending}>Save</Button>
                <Button
                  type="button"
                  variant="outline"
                  className="text-red-600"
                  onClick={async () => {
                    if (!confirm("Delete this task?")) return;
                    const res = await deleteTask(task.id);
                    if (res.error) alert(res.error);
                    else onClose();
                  }}
                >
                  Delete
                </Button>
              </div>
            </form>
          ) : (
            task.description && (
              <p className="text-sm text-muted-foreground">{task.description}</p>
            )
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
