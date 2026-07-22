"use client";

import { deleteWorkflow } from "@/lib/actions/workflows";
import type { Team, Workflow, WorkflowStep } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function WorkflowCard({
  workflow,
  steps,
  teams,
}: {
  workflow: Workflow;
  steps: WorkflowStep[];
  teams: Team[];
}) {
  const teamName = (id: string | null) =>
    teams.find((t) => t.id === id)?.name ?? "Any department";
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg">{workflow.name}</CardTitle>
        <Button
          variant="ghost"
          size="sm"
          className="text-red-600"
          onClick={() => deleteWorkflow(workflow.id)}
        >
          Delete
        </Button>
      </CardHeader>
      <CardContent>
        <ol className="space-y-1 text-sm">
          {steps.map((s) => (
            <li key={s.id} className="flex gap-2">
              <span className="font-medium">{s.position + 1}.</span>
              <span className="flex-1">{s.title}</span>
              <span className="text-muted-foreground">
                {teamName(s.assignee_team_id)}
              </span>
              <span className="text-muted-foreground">
                {s.due_date_offset_days === 0
                  ? "on due date"
                  : s.due_date_offset_days < 0
                    ? `${-s.due_date_offset_days}d before`
                    : `${s.due_date_offset_days}d after`}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">
          These stages are the status options when a task uses this workflow.
        </p>
      </CardContent>
    </Card>
  );
}
