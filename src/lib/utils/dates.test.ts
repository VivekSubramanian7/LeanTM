import { describe, it, expect } from "vitest";
import { calcStepDueDate } from "./dates";

describe("calcStepDueDate", () => {
  it("subtracts days for negative offsets (2 days before)", () => {
    expect(calcStepDueDate("2026-08-10", -2)).toBe("2026-08-08");
  });
  it("adds days for positive offsets (1 day after)", () => {
    expect(calcStepDueDate("2026-08-10", 1)).toBe("2026-08-11");
  });
  it("returns the anchor date for offset 0", () => {
    expect(calcStepDueDate("2026-08-10", 0)).toBe("2026-08-10");
  });
  it("crosses month boundaries", () => {
    expect(calcStepDueDate("2026-08-01", -3)).toBe("2026-07-29");
  });
});
