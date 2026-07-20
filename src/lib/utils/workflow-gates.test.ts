import { describe, it, expect } from "vitest";
import {
  nextPendingStep,
  gatesAfterRework,
  initialGatesForSteps,
} from "./workflow-gates";
import type { GateStep } from "./workflow-gates";

function step(
  id: string,
  position: number,
  gate: GateStep["workflow_gate"]
): GateStep {
  return { id, workflow_step_position: position, workflow_gate: gate };
}

describe("initialGatesForSteps", () => {
  it("marks first active and rest pending", () => {
    expect(initialGatesForSteps(3)).toEqual(["active", "pending", "pending"]);
  });
  it("handles empty", () => {
    expect(initialGatesForSteps(0)).toEqual([]);
  });
});

describe("nextPendingStep", () => {
  const siblings = [
    step("w", 0, "done"),
    step("d", 1, "pending"),
    step("r", 2, "pending"),
  ];

  it("returns the next pending after the completed step", () => {
    expect(nextPendingStep(siblings, "w")?.id).toBe("d");
  });

  it("returns null when no later pending", () => {
    const allDone = [
      step("w", 0, "done"),
      step("d", 1, "done"),
      step("r", 2, "done"),
    ];
    expect(nextPendingStep(allDone, "r")).toBeNull();
  });
});

describe("gatesAfterRework", () => {
  it("reactivates target and parks later steps", () => {
    const siblings = [
      step("w", 0, "done"),
      step("d", 1, "done"),
      step("r", 2, "active"),
    ];
    const gates = gatesAfterRework(siblings, "w");
    expect(gates.get("w")).toBe("active");
    expect(gates.get("d")).toBe("pending");
    expect(gates.get("r")).toBe("pending");
  });

  it("keeps earlier steps done when sending back to middle", () => {
    const siblings = [
      step("w", 0, "done"),
      step("d", 1, "done"),
      step("r", 2, "active"),
    ];
    const gates = gatesAfterRework(siblings, "d");
    expect(gates.get("w")).toBe("done");
    expect(gates.get("d")).toBe("active");
    expect(gates.get("r")).toBe("pending");
  });
});
