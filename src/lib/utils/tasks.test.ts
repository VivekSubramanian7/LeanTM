import { describe, it, expect } from "vitest";
import { flatRootTasks } from "./tasks";
import type { Task } from "@/lib/types/database";

function task(
  partial: Partial<Task> & Pick<Task, "id" | "title" | "due_date">
): Task {
  return {
    org_id: "o1",
    description: null,
    caption: null,
    subcopy: null,
    feed: null,
    notes: null,
    posted_link: null,
    created_by: null,
    assignee_id: null,
    client_id: null,
    state_id: "s1",
    workflow_id: null,
    current_step_id: null,
    parent_task_id: null,
    workflow_step_position: null,
    workflow_gate: null,
    definition_of_done: [],
    completed_at: null,
    created_at: "",
    updated_at: "",
    ...partial,
  };
}

describe("flatRootTasks", () => {
  it("excludes legacy children and sorts by due date", () => {
    const parent = task({
      id: "p1",
      title: "Campaign",
      due_date: "2026-08-10",
    });
    const other = task({
      id: "o1",
      title: "Other",
      due_date: "2026-08-05",
    });
    const child = task({
      id: "c1",
      title: "Child",
      due_date: "2026-08-08",
      parent_task_id: "p1",
    });

    const flat = flatRootTasks([child, parent, other]);
    expect(flat.map((t) => t.id)).toEqual(["o1", "p1"]);
  });
});
