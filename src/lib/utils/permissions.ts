import type { Role } from "@/lib/types/database";

export function canManageTasks(role: Role): boolean {
  return role === "founder" || role === "admin";
}

/** Founders and admins may assign to anyone in the org (caller enforces org). */
export function canAssignTo(
  actor: { id: string; role: Role },
  _target?: { id: string; admin_id?: string | null }
): boolean {
  return actor.role === "founder" || actor.role === "admin";
}
