"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/types/database";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/components/layout/signout-button";

const links: { href: string; label: string; roles: Role[] }[] = [
  { href: "/dashboard", label: "Dashboard", roles: ["founder", "admin"] },
  { href: "/tasks", label: "Tasks", roles: ["founder", "admin", "member"] },
  { href: "/calendar", label: "Calendar", roles: ["founder", "admin", "member"] },
  { href: "/workflows", label: "Workflows", roles: ["founder", "admin"] },
  { href: "/settings/states", label: "Task states", roles: ["founder", "admin"] },
  { href: "/settings/teams", label: "Teams", roles: ["founder"] },
  { href: "/settings/members", label: "Members", roles: ["founder", "admin"] },
  { href: "/settings/clients", label: "Clients", roles: ["founder", "admin"] },
];

export function Sidebar({ role, fullName }: { role: Role; fullName: string }) {
  const pathname = usePathname();
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r bg-background p-4">
      <div className="mb-6 text-lg font-bold">LeanTM</div>
      <nav className="flex flex-1 flex-col gap-1">
        {links
          .filter((l) => l.roles.includes(role))
          .map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm hover:bg-muted",
                pathname.startsWith(l.href) && "bg-muted font-medium"
              )}
            >
              {l.label}
            </Link>
          ))}
      </nav>
      <div className="mt-4 border-t pt-4">
        <p className="mb-2 truncate text-sm text-muted-foreground">{fullName}</p>
        <SignOutButton />
      </div>
    </aside>
  );
}
