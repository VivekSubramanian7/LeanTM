"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { createTask } from "@/lib/actions/tasks";
import type { ActionState } from "@/lib/actions/auth";
import type { Client, Profile, TaskState, Workflow } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

export function NewTaskDialog({
  states,
  assignables,
  clients,
  workflows,
}: {
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  workflows: Workflow[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createTask,
    {}
  );

  useEffect(() => {
    // Close the dialog after a successful submit (no error on a settled action)
    if (!pending && open && state.error === undefined && state !== undefined) return;
  }, [pending, open, state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>New task</DialogTrigger>
      <DialogContent>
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
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" name="description" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="assigneeId">Assignee</Label>
              <select id="assigneeId" name="assigneeId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue="">
                <option value="">Unassigned</option>
                {assignables.map((p) => (
                  <option key={p.id} value={p.id}>{p.full_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="stateId">State</Label>
              <select id="stateId" name="stateId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue={states[0]?.id}>
                {states.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="clientId">Client</Label>
              <select id="clientId" name="clientId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue="">
                <option value="">None</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dueDate">Due date</Label>
              <Input id="dueDate" name="dueDate" type="date" required />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="workflowId">Workflow (optional — generates step tasks)</Label>
            <select id="workflowId" name="workflowId" className="h-9 w-full rounded-md border px-2 text-sm" defaultValue="">
              <option value="">None</option>
              {workflows.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Creating…" : "Create task"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
