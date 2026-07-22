"use client";

import { useActionState } from "react";
import { createTask } from "@/lib/actions/tasks";
import type { ActionState } from "@/lib/actions/auth";
import type { Client, Profile, TaskState } from "@/lib/types/database";
import type { WorkflowWithSteps } from "@/lib/data/org-lookups";
import {
  StageRosterFields,
  buildStageDrafts,
  stagesToFormJson,
  type StageDraft,
} from "@/components/tasks/stage-roster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useEffect, useMemo, useState } from "react";

export function NewTaskDialog({
  states,
  assignables,
  clients,
  workflows,
  teamNameById,
}: {
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  workflows: WorkflowWithSteps[];
  teamNameById?: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const [workflowId, setWorkflowId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [stages, setStages] = useState<StageDraft[]>([]);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createTask,
    {}
  );

  const teamName = useMemo(
    () => (id: string | null) =>
      (id && teamNameById?.[id]) || "Any department",
    [teamNameById]
  );

  const selectedWorkflow = workflows.find((w) => w.id === workflowId);

  useEffect(() => {
    if (!selectedWorkflow) {
      setStages([]);
      return;
    }
    setStages(buildStageDrafts(selectedWorkflow.steps, dueDate, teamName));
  }, [selectedWorkflow, dueDate, teamName]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>New task</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
        </DialogHeader>
        <form
          action={async (fd) => {
            formAction(fd);
            setOpen(false);
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="workflowId">Workflow template</Label>
            <select
              id="workflowId"
              name="workflowId"
              className="h-9 w-full rounded-md border px-2 text-sm"
              value={workflowId}
              onChange={(e) => setWorkflowId(e.target.value)}
            >
              <option value="">None (use org states)</option>
              {workflows.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              Choose the template first — stage due dates appear at the bottom.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" required />
          </div>

          <div className="space-y-2">
            <Label htmlFor="caption">Caption</Label>
            <Textarea id="caption" name="caption" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="subcopy">Subcopy</Label>
            <Textarea id="subcopy" name="subcopy" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="feed">Feed</Label>
            <Textarea id="feed" name="feed" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="notes">Notes (optional)</Label>
            <Textarea id="notes" name="notes" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="postedLink">Posted link</Label>
            <Input
              id="postedLink"
              name="postedLink"
              type="url"
              placeholder="https://"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" name="description" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            {!workflowId && (
              <div className="space-y-2">
                <Label htmlFor="assigneeId">Assignee</Label>
                <select
                  id="assigneeId"
                  name="assigneeId"
                  className="h-9 w-full rounded-md border px-2 text-sm"
                  defaultValue=""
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
            {!workflowId && (
              <div className="space-y-2">
                <Label htmlFor="stateId">State</Label>
                <select
                  id="stateId"
                  name="stateId"
                  className="h-9 w-full rounded-md border px-2 text-sm"
                  defaultValue={states[0]?.id}
                >
                  {states.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {workflowId && (
              <input
                type="hidden"
                name="stateId"
                value={
                  states.find((s) => !s.is_terminal)?.id ?? states[0]?.id
                }
              />
            )}
            <div className="space-y-2">
              <Label htmlFor="clientId">Client</Label>
              <select
                id="clientId"
                name="clientId"
                className="h-9 w-full rounded-md border px-2 text-sm"
                defaultValue=""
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
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          {stages.length > 0 && (
            <>
              <input
                type="hidden"
                name="stages"
                value={stagesToFormJson(stages)}
              />
              <StageRosterFields
                stages={stages}
                assignables={assignables}
                onChange={setStages}
              />
            </>
          )}
          {state.error && (
            <p className="text-sm text-red-600">{state.error}</p>
          )}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Creating…" : "Create task"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
