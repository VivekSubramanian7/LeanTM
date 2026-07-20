"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import {
  changeTaskState,
  updateTask,
  deleteTask,
  requestWorkflowChanges,
} from "@/lib/actions/tasks";
import type { ActionState } from "@/lib/actions/auth";
import type { Client, Profile, TaskState } from "@/lib/types/database";
import type { TaskWithJoins } from "@/components/tasks/task-table";
import {
  WorkflowPipeline,
  GateBadge,
} from "@/components/tasks/workflow-pipeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

function ReadOnlyField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{label}</p>
      <p className="text-sm text-muted-foreground whitespace-pre-wrap">
        {value || "—"}
      </p>
    </div>
  );
}

function stepLabel(title: string): string {
  const parts = title.split(" — ");
  return parts.length > 1 ? parts[parts.length - 1]! : title;
}

export function TaskSheet({
  task,
  workflowChildren,
  states,
  assignables,
  clients,
  canManage,
  currentUserId,
  onClose,
}: {
  task: TaskWithJoins | null;
  workflowChildren: TaskWithJoins[];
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
  const [reworkTarget, setReworkTarget] = useState("");
  const [reworkNote, setReworkNote] = useState("");
  const [reworkPending, setReworkPending] = useState(false);

  const earlierSiblings = useMemo(() => {
    if (!task?.parent_task_id) return [];
    const pos = task.workflow_step_position ?? 0;
    return workflowChildren
      .filter((c) => (c.workflow_step_position ?? 0) < pos)
      .sort(
        (a, b) =>
          (a.workflow_step_position ?? 0) - (b.workflow_step_position ?? 0)
      );
  }, [task, workflowChildren]);

  if (!task) return null;

  const isChild = !!task.parent_task_id;
  const isParentWithPipeline =
    !task.parent_task_id && workflowChildren.length > 0;
  const gatePending = task.workflow_gate === "pending";
  const canChangeState =
    (canManage || task.assignee_id === currentUserId) &&
    !(gatePending && !canManage);
  const canRequestChanges =
    isChild &&
    earlierSiblings.length > 0 &&
    (canManage ||
      (task.assignee_id === currentUserId && task.workflow_gate === "active"));

  const assigneeName =
    task.assignee?.full_name ??
    assignables.find((p) => p.id === task.assignee_id)?.full_name ??
    "Unassigned";
  const clientName =
    task.client?.name ??
    clients.find((c) => c.id === task.client_id)?.name ??
    "None";

  return (
    <Sheet open={!!task} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2">
            {task.title}
            {isChild && <GateBadge gate={task.workflow_gate} />}
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-4 p-4">
          {isParentWithPipeline && (
            <WorkflowPipeline steps={workflowChildren} />
          )}

          {gatePending && !canManage && (
            <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">
              This step is waiting for an earlier department to finish.
            </p>
          )}

          <div className="space-y-2">
            <Label>State</Label>
            <select
              key={`${task.id}-${task.state_id}`}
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
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {canRequestChanges && (
            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm font-medium">Request changes</p>
              <p className="text-xs text-muted-foreground">
                Send this work back to an earlier step. Later steps become
                pending again.
              </p>
              <div className="space-y-2">
                <Label htmlFor="reworkTarget">Send back to</Label>
                <select
                  id="reworkTarget"
                  className="h-9 w-full rounded-md border px-2 text-sm"
                  value={reworkTarget}
                  onChange={(e) => setReworkTarget(e.target.value)}
                >
                  <option value="">Select step…</option>
                  {earlierSiblings.map((s) => (
                    <option key={s.id} value={s.id}>
                      {stepLabel(s.title)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reworkNote">Note (optional)</Label>
                <Textarea
                  id="reworkNote"
                  value={reworkNote}
                  onChange={(e) => setReworkNote(e.target.value)}
                  placeholder="What needs to change?"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!reworkTarget || reworkPending}
                onClick={async () => {
                  setReworkPending(true);
                  const res = await requestWorkflowChanges(
                    task.id,
                    reworkTarget,
                    reworkNote
                  );
                  setReworkPending(false);
                  if (res.error) alert(res.error);
                  else onClose();
                }}
              >
                {reworkPending ? "Sending…" : "Send back"}
              </Button>
            </div>
          )}

          {canManage ? (
            <form action={formAction} className="space-y-4">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="stateId" value={task.state_id} />
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  name="title"
                  defaultValue={task.title}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  name="description"
                  defaultValue={task.description ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="assigneeId">Assignee</Label>
                <select
                  id="assigneeId"
                  name="assigneeId"
                  className="h-9 w-full rounded-md border px-2 text-sm"
                  defaultValue={task.assignee_id ?? ""}
                >
                  <option value="">Unassigned</option>
                  {assignables.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="clientId">Client</Label>
                <select
                  id="clientId"
                  name="clientId"
                  className="h-9 w-full rounded-md border px-2 text-sm"
                  defaultValue={task.client_id ?? ""}
                >
                  <option value="">None</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="dueDate">Due date</Label>
                <Input
                  id="dueDate"
                  name="dueDate"
                  type="date"
                  defaultValue={task.due_date}
                  required
                />
              </div>
              {state.error && (
                <p className="text-sm text-red-600">{state.error}</p>
              )}
              <div className="flex gap-2">
                <Button type="submit" disabled={pending}>
                  Save
                </Button>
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
            <div className="space-y-4 border-t pt-4">
              <ReadOnlyField label="Title" value={task.title} />
              <ReadOnlyField
                label="Description"
                value={task.description ?? ""}
              />
              <ReadOnlyField label="Assignee" value={assigneeName} />
              <ReadOnlyField label="Client" value={clientName} />
              <ReadOnlyField label="Due date" value={task.due_date} />
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
