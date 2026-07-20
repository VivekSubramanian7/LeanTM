import type { Role } from "@/lib/types/database";

export function canManageTasks(role: Role): boolean {
  return role === "founder" || role === "admin";
}

export function canAssignTo(
  actor: { id: string; role: Role },
  target: { id: string; admin_id: string | null }
): boolean {
  if (actor.role === "founder") return true;
  if (actor.role === "admin")
    return target.id === actor.id || target.admin_id === actor.id;
  return false;
}
