import { describe, it, expect } from "vitest";
import {
  assertCanAssign,
  buildAvailableCapacityRows,
  countUsedToday,
  expandCapacityTasks,
  isAtCapacity,
  remainingCapacity,
  type CapacityTask,
} from "./capacity";

const day = "2026-07-21";

const tasks: CapacityTask[] = [
  { id: "1", assignee_id: "a", due_date: day, is_terminal: false },
  { id: "2", assignee_id: "a", due_date: day, is_terminal: false },
  { id: "3", assignee_id: "a", due_date: day, is_terminal: true },
  { id: "4", assignee_id: "a", due_date: "2026-07-22", is_terminal: false },
  { id: "5", assignee_id: "b", due_date: day, is_terminal: false },
  { id: "6", assignee_id: "a", due_date: "2026-07-19", is_terminal: false }, // overdue pending
  { id: "7", assignee_id: "a", due_date: "2026-07-18", is_terminal: true }, // overdue done
];

describe("expandCapacityTasks", () => {
  it("uses stage assignee and stage due date for workflow tasks", () => {
    const units = expandCapacityTasks([
      {
        id: "t1",
        assignee_id: "a",
        due_date: "2026-07-30",
        is_terminal: false,
        workflow_id: "w1",
        task_stages: [
          {
            id: "s1",
            assignee_id: "a",
            due_date: "2026-07-21",
            completed_at: null,
          },
          {
            id: "s2",
            assignee_id: "b",
            due_date: "2026-07-28",
            completed_at: null,
          },
        ],
      },
    ]);
    expect(units).toEqual([
      {
        id: "t1:s1",
        assignee_id: "a",
        due_date: "2026-07-21",
        is_terminal: false,
      },
      {
        id: "t1:s2",
        assignee_id: "b",
        due_date: "2026-07-28",
        is_terminal: false,
      },
    ]);
    // Task-level due 07-30 must not load a for today; stage due 07-21 does.
    expect(countUsedToday(units, "a", day)).toBe(1);
    expect(countUsedToday(units, "b", day)).toBe(0);
  });

  it("ignores completed stages and falls back to task fields without workflow", () => {
    const units = expandCapacityTasks([
      {
        id: "t1",
        assignee_id: "a",
        due_date: "2026-07-30",
        is_terminal: false,
        workflow_id: "w1",
        task_stages: [
          {
            id: "s1",
            assignee_id: "a",
            due_date: "2026-07-20",
            completed_at: "2026-07-20T12:00:00Z",
          },
          {
            id: "s2",
            assignee_id: "b",
            due_date: day,
            completed_at: null,
          },
        ],
      },
      {
        id: "t2",
        assignee_id: "a",
        due_date: day,
        is_terminal: false,
        workflow_id: null,
        task_stages: [],
      },
    ]);
    expect(countUsedToday(units, "a", day)).toBe(1); // only t2
    expect(countUsedToday(units, "b", day)).toBe(1); // s2
  });

  it("excludes all stage units for a task id", () => {
    const units = expandCapacityTasks([
      {
        id: "t1",
        assignee_id: "a",
        due_date: "2026-07-30",
        is_terminal: false,
        workflow_id: "w1",
        task_stages: [
          {
            id: "s1",
            assignee_id: "a",
            due_date: day,
            completed_at: null,
          },
        ],
      },
    ]);
    expect(countUsedToday(units, "a", day, "t1")).toBe(0);
  });
});

describe("countUsedToday", () => {
  it("counts non-terminal tasks due that day plus overdue pending", () => {
    // ids 1,2 (today) + 6 (overdue open); not 3 (done), 4 (future), 7 (done overdue)
    expect(countUsedToday(tasks, "a", day)).toBe(3);
  });
  it("ignores other assignees; includes earlier days when looking at a later day", () => {
    expect(countUsedToday(tasks, "b", day)).toBe(1);
    // On Jul 22: 1,2,6 overdue/open + 4 due that day = 4
    expect(countUsedToday(tasks, "a", "2026-07-22")).toBe(4);
  });
  it("can exclude a task id (updates)", () => {
    expect(countUsedToday(tasks, "a", day, "1")).toBe(2);
  });
});

describe("remainingCapacity / isAtCapacity", () => {
  it("unlimited never at capacity", () => {
    expect(remainingCapacity(null, 99)).toBeNull();
    expect(isAtCapacity(null, 99)).toBe(false);
  });
  it("computes remaining and at-capacity", () => {
    expect(remainingCapacity(3, 1)).toBe(2);
    expect(remainingCapacity(2, 2)).toBe(0);
    expect(remainingCapacity(2, 5)).toBe(0);
    expect(isAtCapacity(2, 2)).toBe(true);
    expect(isAtCapacity(2, 1)).toBe(false);
  });
});

describe("assertCanAssign", () => {
  it("allows when soft mode", () => {
    expect(
      assertCanAssign({
        blockOverwork: false,
        maxTasksPerDay: 1,
        usedToday: 5,
        assigneeName: "Alex",
      })
    ).toBeNull();
  });
  it("allows unlimited even when blocking", () => {
    expect(
      assertCanAssign({
        blockOverwork: true,
        maxTasksPerDay: null,
        usedToday: 99,
        assigneeName: "Alex",
      })
    ).toBeNull();
  });
  it("allows under the limit", () => {
    expect(
      assertCanAssign({
        blockOverwork: true,
        maxTasksPerDay: 3,
        usedToday: 2,
        assigneeName: "Alex",
      })
    ).toBeNull();
  });
  it("blocks at or over limit with plain-language error", () => {
    const err = assertCanAssign({
      blockOverwork: true,
      maxTasksPerDay: 2,
      usedToday: 2,
      assigneeName: "Alex",
    });
    expect(err).toContain("Alex");
    expect(err).toContain("no capacity left today");
    expect(err).toContain("max 2");
    expect(err).toContain("Setting");
  });
});

describe("buildAvailableCapacityRows", () => {
  it("omits at-capacity and inactive; sorts limited then unlimited", () => {
    const members = [
      {
        id: "a",
        full_name: "Ada",
        is_active: true,
        max_tasks_per_day: 2,
      },
      {
        id: "b",
        full_name: "Bea",
        is_active: true,
        max_tasks_per_day: 5,
      },
      {
        id: "c",
        full_name: "Cam",
        is_active: true,
        max_tasks_per_day: null,
      },
      {
        id: "d",
        full_name: "Dan",
        is_active: false,
        max_tasks_per_day: 10,
      },
    ];
    // a used=3 → at capacity (max 2), hidden
    // b used=1 → 4 left
    // c unlimited
    // d inactive
    const rows = buildAvailableCapacityRows(members, tasks, day);
    expect(rows.map((r) => r.profileId)).toEqual(["b", "c"]);
    expect(rows[0]).toMatchObject({ remaining: 4 });
    expect(rows[1]).toMatchObject({ remaining: null });
  });
});
