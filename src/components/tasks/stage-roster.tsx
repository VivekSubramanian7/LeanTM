"use client";

import { calcStepDueDate } from "@/lib/utils/dates";
import type { Profile, WorkflowStep } from "@/lib/types/database";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type StageDraft = {
  stepId: string;
  title: string;
  teamLabel: string;
  assigneeId: string;
  dueDate: string;
};

export function buildStageDrafts(
  steps: WorkflowStep[],
  anchorDueDate: string,
  teamName: (id: string | null) => string,
  existing?: { workflow_step_id: string; assignee_id: string | null; due_date: string }[]
): StageDraft[] {
  const byStep = new Map(
    (existing ?? []).map((e) => [e.workflow_step_id, e])
  );
  return steps.map((s) => {
    const ex = byStep.get(s.id);
    return {
      stepId: s.id,
      title: s.title,
      teamLabel: teamName(s.assignee_team_id),
      assigneeId: ex?.assignee_id ?? "",
      dueDate:
        ex?.due_date ??
        (anchorDueDate
          ? calcStepDueDate(anchorDueDate, s.due_date_offset_days)
          : ""),
    };
  });
}

export function stagesToFormJson(stages: StageDraft[]): string {
  return JSON.stringify(
    stages.map((s) => ({
      stepId: s.stepId,
      assigneeId: s.assigneeId || "",
      dueDate: s.dueDate,
    }))
  );
}

/** Editable per-stage assignee + due date roster. */
export function StageRosterFields({
  stages,
  assignables,
  onChange,
  readOnly,
}: {
  stages: StageDraft[];
  assignables: Profile[];
  onChange?: (next: StageDraft[]) => void;
  readOnly?: boolean;
}) {
  if (stages.length === 0) return null;

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium">Stages</p>
        <p className="text-xs text-muted-foreground">
          Due dates are proposed from the workflow. Assignees are optional —
          leave blank and an admin assigns when the stage is active.
        </p>
      </div>
      {stages.map((s, i) => (
        <div
          key={s.stepId}
          className="grid gap-2 rounded-md border p-3 sm:grid-cols-[minmax(8rem,1.2fr)_1fr_1fr]"
        >
          <div>
            <p className="text-sm font-medium">
              {i + 1}. {s.title}
            </p>
            <p className="text-xs text-muted-foreground">{s.teamLabel}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Assignee</Label>
            {readOnly ? (
              <p className="text-sm text-muted-foreground">
                {assignables.find((p) => p.id === s.assigneeId)?.full_name ??
                  "Unassigned"}
              </p>
            ) : (
              <select
                className="h-9 w-full rounded-md border px-2 text-sm"
                value={s.assigneeId}
                onChange={(e) => {
                  const next = stages.map((row, j) =>
                    j === i ? { ...row, assigneeId: e.target.value } : row
                  );
                  onChange?.(next);
                }}
              >
                <option value="">Unassigned</option>
                {assignables.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Stage due</Label>
            {readOnly ? (
              <p className="text-sm text-muted-foreground">{s.dueDate || "—"}</p>
            ) : (
              <Input
                type="date"
                value={s.dueDate}
                onChange={(e) => {
                  const next = stages.map((row, j) =>
                    j === i ? { ...row, dueDate: e.target.value } : row
                  );
                  onChange?.(next);
                }}
                required
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
