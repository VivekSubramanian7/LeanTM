import type { WorkflowGate } from "@/lib/types/database";

export interface GateStep {
  id: string;
  workflow_step_position: number | null;
  workflow_gate: WorkflowGate | null;
}

/** Next sibling to activate after completing `completedId` (by step position). */
export function nextPendingStep(
  siblings: GateStep[],
  completedId: string
): GateStep | null {
  const completed = siblings.find((s) => s.id === completedId);
  if (!completed) return null;
  const pos = completed.workflow_step_position ?? 0;
  const pending = siblings
    .filter(
      (s) =>
        s.workflow_gate === "pending" &&
        (s.workflow_step_position ?? 0) > pos
    )
    .sort(
      (a, b) =>
        (a.workflow_step_position ?? 0) - (b.workflow_step_position ?? 0)
    );
  return pending[0] ?? null;
}

/**
 * After request-changes to `targetId`: target becomes active;
 * every sibling at a later position (including the requester) becomes pending;
 * earlier siblings stay done (or pending if somehow not done — only target is active).
 */
export function gatesAfterRework(
  siblings: GateStep[],
  targetId: string
): Map<string, WorkflowGate> {
  const target = siblings.find((s) => s.id === targetId);
  if (!target) return new Map();
  const targetPos = target.workflow_step_position ?? 0;
  const result = new Map<string, WorkflowGate>();
  for (const s of siblings) {
    const pos = s.workflow_step_position ?? 0;
    if (s.id === targetId) result.set(s.id, "active");
    else if (pos > targetPos) result.set(s.id, "pending");
    else result.set(s.id, s.workflow_gate === "done" ? "done" : "done");
  }
  return result;
}

/** Initial gates when creating workflow children (sorted by position). */
export function initialGatesForSteps(stepCount: number): WorkflowGate[] {
  if (stepCount <= 0) return [];
  return Array.from({ length: stepCount }, (_, i) =>
    i === 0 ? "active" : "pending"
  );
}
