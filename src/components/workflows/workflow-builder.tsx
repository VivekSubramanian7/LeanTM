"use client";

import { useState } from "react";
import { useActionState } from "react";
import { createWorkflow } from "@/lib/actions/workflows";
import type { ActionState } from "@/lib/actions/auth";
import type { Team } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface DraftStep {
  title: string;
  assigneeTeamId: string | null;
  offsetDays: number;
}

export function WorkflowBuilder({ teams }: { teams: Team[] }) {
  const [steps, setSteps] = useState<DraftStep[]>([
    { title: "", assigneeTeamId: null, offsetDays: 0 },
  ]);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createWorkflow,
    {}
  );

  const update = (i: number, patch: Partial<DraftStep>) =>
    setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">New workflow</CardTitle>
        <p className="text-sm text-muted-foreground">
          Stages become the task&apos;s status options. Each stage has a default
          team (for context) and a proposed due-date offset from the task due
          date. Admins assign people per stage on the task.
        </p>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Workflow name</Label>
            <Input
              id="name"
              name="name"
              placeholder="e.g. Social content"
              required
              className="max-w-sm"
            />
          </div>
          <input
            type="hidden"
            name="steps"
            value={JSON.stringify(steps.filter((s) => s.title))}
          />
          <div className="space-y-3">
            {steps.map((s, i) => (
              <div
                key={i}
                className="flex flex-wrap items-end gap-3 rounded-md border p-3"
              >
                <span className="pb-2 text-sm font-medium text-muted-foreground">
                  Stage {i + 1}
                </span>
                <div>
                  <Label>Stage name</Label>
                  <Input
                    value={s.title}
                    onChange={(e) => update(i, { title: e.target.value })}
                    placeholder="e.g. Copy QC"
                  />
                </div>
                <div>
                  <Label>Default team</Label>
                  <select
                    className="block h-9 rounded-md border px-2 text-sm"
                    value={s.assigneeTeamId ?? ""}
                    onChange={(e) =>
                      update(i, { assigneeTeamId: e.target.value || null })
                    }
                  >
                    <option value="">Any department</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Due offset (days)</Label>
                  <Input
                    type="number"
                    className="w-24"
                    value={s.offsetDays}
                    onChange={(e) =>
                      update(i, {
                        offsetDays: parseInt(e.target.value || "0", 10),
                      })
                    }
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    negative = before task due date
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setSteps((prev) => prev.filter((_, j) => j !== i))
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setSteps((prev) => [
                  ...prev,
                  { title: "", assigneeTeamId: null, offsetDays: 0 },
                ])
              }
            >
              Add stage
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save workflow"}
            </Button>
          </div>
          {state.error && (
            <p className="text-sm text-red-600">{state.error}</p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
