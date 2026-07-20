import { describe, it, expect } from "vitest";
import { nestWorkflowTasks } from "./tasks";
import type { Task } from "@/lib/types/database";

function task(
  partial: Partial<Task> & Pick<Task, "id" | "title" | "due_date">
): Task {
  return {
    org_id: "o1",
    description: null,
    created_by: null,
    assignee_id: null,
    client_id: null,
    state_id: "s1",
    workflow_id: null,
    parent_task_id: null,
    workflow_step_position: null,
    workflow_gate: null,
    completed_at: null,
    created_at: "",
    updated_at: "",
    ...partial,
  };
}

describe("nestWorkflowTasks", () => {
  it("places children directly under their parent in step order", () => {
    const parent = task({
      id: "p1",
      title: "SimpleFlow Task",
      due_date: "2026-08-10",
    });
    const other = task({
      id: "o1",
      title: "Write a Copy",
      due_date: "2026-08-05",
    });
    const copy = task({
      id: "c1",
      title: "Copy",
      due_date: "2026-08-08",
      parent_task_id: "p1",
      workflow_step_position: 0,
    });
    const design = task({
      id: "c2",
      title: "Design",
      due_date: "2026-08-09",
      parent_task_id: "p1",
      workflow_step_position: 1,
    });
    const review = task({
      id: "c3",
      title: "Review",
      due_date: "2026-08-11",
      parent_task_id: "p1",
      workflow_step_position: 2,
    });

    const nested = nestWorkflowTasks([copy, design, other, review, parent]);
    expect(nested.map((t) => t.id)).toEqual(["o1", "p1", "c1", "c2", "c3"]);
  });

  it("keeps orphan children when parent is not in the list", () => {
    const orphan = task({
      id: "c1",
      title: "Orphan step",
      due_date: "2026-08-01",
      parent_task_id: "missing",
      workflow_step_position: 0,
    });
    const nested = nestWorkflowTasks([orphan]);
    expect(nested).toHaveLength(1);
    expect(nested[0].id).toBe("c1");
  });
});
