import { describe, it, expect } from "vitest";
import { computeKpis, computeMemberMetrics, type MetricTask } from "./metrics";

const now = new Date("2026-07-20T12:00:00Z");

const tasks: MetricTask[] = [
  // completed on time (due 7/15, completed 7/14)
  { assignee_id: "m1", due_date: "2026-07-15", completed_at: "2026-07-14T10:00:00Z", is_terminal: true },
  // completed late (due 7/10, completed 7/12)
  { assignee_id: "m1", due_date: "2026-07-10", completed_at: "2026-07-12T10:00:00Z", is_terminal: true },
  // overdue open task (due 7/18, not done)
  { assignee_id: "m2", due_date: "2026-07-18", completed_at: null, is_terminal: false },
  // future open task
  { assignee_id: "m2", due_date: "2026-07-25", completed_at: null, is_terminal: false },
];

describe("computeKpis", () => {
  it("computes totals, completed, overdue, on-time rate", () => {
    const k = computeKpis(tasks, now);
    expect(k.total).toBe(4);
    expect(k.completed).toBe(2);
    expect(k.overdue).toBe(1);
    expect(k.onTimeRate).toBe(0.5); // 1 of 2 completed on time
  });
  it("onTimeRate is null with no completions", () => {
    expect(computeKpis([tasks[2]], now).onTimeRate).toBeNull();
  });
});

describe("computeMemberMetrics", () => {
  it("groups per assignee", () => {
    const rows = computeMemberMetrics(tasks, now);
    const m1 = rows.find((r) => r.assigneeId === "m1")!;
    expect(m1.total).toBe(2);
    expect(m1.completed).toBe(2);
    expect(m1.overdue).toBe(0);
    expect(m1.onTimeRate).toBe(0.5);
    const m2 = rows.find((r) => r.assigneeId === "m2")!;
    expect(m2.overdue).toBe(1);
    expect(m2.onTimeRate).toBeNull();
  });
  it("ignores unassigned tasks", () => {
    const rows = computeMemberMetrics(
      [{ assignee_id: null, due_date: "2026-07-01", completed_at: null, is_terminal: false }],
      now
    );
    expect(rows).toHaveLength(0);
  });
});
