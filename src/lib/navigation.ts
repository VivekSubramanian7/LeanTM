import type { Role } from "@/lib/types/database";

export type NavLink = {
  href: string;
  label: string;
  roles: Role[];
};

export const PRIMARY_NAV: NavLink[] = [
  { href: "/dashboard", label: "Dashboard", roles: ["founder", "admin"] },
  { href: "/tasks", label: "Tasks", roles: ["founder", "admin", "member"] },
  { href: "/calendar", label: "Calendar", roles: ["founder", "admin", "member"] },
  { href: "/clients", label: "Clients", roles: ["founder", "admin"] },
  { href: "/settings", label: "Settings", roles: ["founder", "admin"] },
];

export const SETTINGS_NAV: NavLink[] = [
  { href: "/settings/workflows", label: "Workflows", roles: ["founder", "admin"] },
  { href: "/settings/members", label: "Team Members", roles: ["founder", "admin"] },
  { href: "/settings/teams", label: "Departments", roles: ["founder"] },
  { href: "/settings/setting", label: "Capacity", roles: ["founder", "admin"] },
];

export const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  tasks: "Tasks",
  calendar: "Calendar",
  clients: "Clients",
  settings: "Settings",
  workflows: "Workflows",
  members: "Team Members",
  teams: "Departments",
  setting: "Capacity",
  states: "States",
};

export function homeHrefForRole(role: Role): string {
  return role === "member" ? "/tasks" : "/dashboard";
}

export function labelForSegment(segment: string): string {
  return (
    SEGMENT_LABELS[segment] ??
    segment.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
