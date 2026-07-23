"use client";

import { useEffect, useMemo, useState } from "react";
import { useActionState } from "react";
import {
  changeTaskState,
  changeTaskStage,
  updateTask,
  deleteTask,
  requestWorkflowChanges,
} from "@/lib/actions/tasks";
import type { ActionState } from "@/lib/actions/auth";
import type { Client, Profile, TaskState, WorkflowStep } from "@/lib/types/database";
import type { TaskWithJoins } from "@/lib/data/task-select";
import {
  StageRosterFields,
  buildStageDrafts,
  stagesToFormJson,
  type StageDraft,
} from "@/components/tasks/stage-roster";
import { StagePipeline } from "@/components/tasks/workflow-pipeline";
import { DefinitionOfDoneChecklist } from "@/components/tasks/definition-of-done-checklist";
import { TaskAttachments } from "@/components/tasks/task-attachments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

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

export function TaskSheet({
  task,
  states,
  assignables,
  clients,
  canManage,
  currentUserId,
  workflowSteps,
  teamNameById,
  onClose,
}: {
  task: TaskWithJoins | null;
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  canManage: boolean;
  currentUserId: string;
  workflowSteps?: WorkflowStep[];
  teamNameById?: Record<string, string>;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateTask,
    {}
  );
  const [reworkTarget, setReworkTarget] = useState("");
  const [reworkNote, setReworkNote] = useState("");
  const [reworkPending, setReworkPending] = useState(false);
  const [stages, setStages] = useState<StageDraft[]>([]);

  const teamName = useMemo(
    () => (id: string | null) =>
      (id && teamNameById?.[id]) || "Any department",
    [teamNameById]
  );

  const stepsForTask = useMemo(() => {
    if (!task?.workflow_id) return [];
    if (workflowSteps?.length) {
      return workflowSteps
        .filter((s) => s.workflow_id === task.workflow_id)
        .sort((a, b) => a.position - b.position);
    }
    return (task.task_stages ?? [])
      .map((ts) => ts.workflow_step)
      .filter((s): s is WorkflowStep => !!s)
      .sort((a, b) => a.position - b.position);
  }, [task, workflowSteps]);

  useEffect(() => {
    if (!task?.workflow_id) {
      setStages([]);
      return;
    }
    setStages(
      buildStageDrafts(
        stepsForTask,
        task.due_date,
        teamName,
        (task.task_stages ?? []).map((ts) => ({
          workflow_step_id: ts.workflow_step_id,
          assignee_id: ts.assignee_id,
          due_date: ts.due_date,
        }))
      )
    );
  }, [task, stepsForTask, teamName]);

  if (!task) return null;

  const isWorkflow = !!task.workflow_id && !!task.current_step_id;
  const canChangeStatus =
    canManage || task.assignee_id === currentUserId;
  const earlierSteps = stepsForTask.filter(
    (s) =>
      s.position <
      (stepsForTask.find((x) => x.id === task.current_step_id)?.position ?? 0)
  );
  const canRequestChanges =
    isWorkflow &&
    earlierSteps.length > 0 &&
    (canManage || task.assignee_id === currentUserId);

  const assigneeName =
    task.assignee?.full_name ??
    assignables.find((p) => p.id === task.assignee_id)?.full_name ??
    "Unassigned";
  const clientName =
    task.client?.name ??
    clients.find((c) => c.id === task.client_id)?.name ??
    "None";
  const currentStageDue =
    task.task_stages?.find((s) => s.workflow_step_id === task.current_step_id)
      ?.due_date ?? null;

  return (
    <Dialog open={!!task} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="flex h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 top-0 left-0 sm:top-1/2 sm:left-1/2 sm:h-[min(96dvh,900px)] sm:w-[min(96vw,960px)] sm:max-w-none sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl"
      >
        <DialogHeader className="shrink-0 border-b px-6 py-4 pr-12">
          <DialogTitle className="text-lg">{task.title}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
          {isWorkflow && stepsForTask.length > 0 && (
            <StagePipeline
              steps={stepsForTask}
              currentStepId={task.current_step_id}
            />
          )}

          <DefinitionOfDoneChecklist
            taskId={task.id}
            items={task.definition_of_done ?? []}
            canToggle={canChangeStatus}
          />

          <TaskAttachments taskId={task.id} canEdit={canChangeStatus} />

          <div className="space-y-2">
            <Label>{isWorkflow ? "Stage" : "State"}</Label>
            {isWorkflow ? (
              <select
                key={`${task.id}-${task.current_step_id}`}
                className="h-9 w-full rounded-md border px-2 text-sm"
                defaultValue={task.current_step_id ?? ""}
                disabled={!canChangeStatus}
                onChange={async (e) => {
                  const res = await changeTaskStage(task.id, e.target.value);
                  if (res.error) alert(res.error);
                  else onClose();
                }}
              >
                {stepsForTask.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            ) : (
              <select
                key={`${task.id}-${task.state_id}`}
                className="h-9 w-full rounded-md border px-2 text-sm"
                defaultValue={task.state_id}
                disabled={!canChangeStatus}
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
            )}
            {currentStageDue && (
              <p className="text-xs text-muted-foreground">
                Stage due: {currentStageDue}
              </p>
            )}
          </div>

          {canRequestChanges && (
            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm font-medium">Request changes</p>
              <p className="text-xs text-muted-foreground">
                Send this task back to an earlier stage.
              </p>
              <div className="space-y-2">
                <Label htmlFor="reworkTarget">Send back to</Label>
                <select
                  id="reworkTarget"
                  className="h-9 w-full rounded-md border px-2 text-sm"
                  value={reworkTarget}
                  onChange={(e) => setReworkTarget(e.target.value)}
                >
                  <option value="">Select stage…</option>
                  {earlierSteps.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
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
              {task.workflow_id && (
                <input type="hidden" name="workflowId" value={task.workflow_id} />
              )}
              {stages.length > 0 && (
                <input
                  type="hidden"
                  name="stages"
                  value={stagesToFormJson(stages)}
                />
              )}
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
                <Label htmlFor="caption">Caption</Label>
                <Textarea
                  id="caption"
                  name="caption"
                  defaultValue={task.caption ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="subcopy">Subcopy</Label>
                <Textarea
                  id="subcopy"
                  name="subcopy"
                  defaultValue={task.subcopy ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="feed">Feed</Label>
                <Textarea
                  id="feed"
                  name="feed"
                  defaultValue={task.feed ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  defaultValue={task.notes ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="postedLink">Posted link</Label>
                <Input
                  id="postedLink"
                  name="postedLink"
                  type="url"
                  defaultValue={task.posted_link ?? ""}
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
              {!isWorkflow && (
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
              )}
              {isWorkflow && (
                <input
                  type="hidden"
                  name="assigneeId"
                  value={task.assignee_id ?? ""}
                />
              )}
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
                <Label htmlFor="dueDate">Task due date</Label>
                <Input
                  id="dueDate"
                  name="dueDate"
                  type="date"
                  defaultValue={task.due_date}
                  required
                />
              </div>
              {stages.length > 0 && (
                <StageRosterFields
                  stages={stages}
                  assignables={assignables}
                  onChange={setStages}
                />
              )}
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
              <ReadOnlyField label="Caption" value={task.caption ?? ""} />
              <ReadOnlyField label="Subcopy" value={task.subcopy ?? ""} />
              <ReadOnlyField label="Feed" value={task.feed ?? ""} />
              <ReadOnlyField label="Notes" value={task.notes ?? ""} />
              <ReadOnlyField
                label="Posted link"
                value={task.posted_link ?? ""}
              />
              <ReadOnlyField
                label="Description"
                value={task.description ?? ""}
              />
              <ReadOnlyField label="Assignee" value={assigneeName} />
              <ReadOnlyField label="Client" value={clientName} />
              <ReadOnlyField label="Task due date" value={task.due_date} />
              {stages.length > 0 && (
                <StageRosterFields
                  stages={stages}
                  assignables={assignables}
                  readOnly
                />
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
