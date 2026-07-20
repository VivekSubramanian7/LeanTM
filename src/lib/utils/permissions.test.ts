import { describe, it, expect } from "vitest";
import { canManageTasks, canAssignTo } from "./permissions";

describe("canManageTasks", () => {
  it("allows founder and admin, denies member", () => {
    expect(canManageTasks("founder")).toBe(true);
    expect(canManageTasks("admin")).toBe(true);
    expect(canManageTasks("member")).toBe(false);
  });
});

describe("canAssignTo", () => {
  const admin = { id: "a1", role: "admin" as const };
  const founder = { id: "f1", role: "founder" as const };

  it("founder can assign to anyone", () => {
    expect(canAssignTo(founder, { id: "m9", admin_id: "a2" })).toBe(true);
  });
  it("admin can assign to their own members", () => {
    expect(canAssignTo(admin, { id: "m1", admin_id: "a1" })).toBe(true);
  });
  it("admin can assign to themselves", () => {
    expect(canAssignTo(admin, { id: "a1", admin_id: null })).toBe(true);
  });
  it("admin cannot assign to another admin's members", () => {
    expect(canAssignTo(admin, { id: "m2", admin_id: "a2" })).toBe(false);
  });
  it("member can never assign", () => {
    expect(
      canAssignTo({ id: "m1", role: "member" }, { id: "m1", admin_id: "a1" })
    ).toBe(false);
  });
});
