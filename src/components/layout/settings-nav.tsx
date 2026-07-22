"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const links: { href: string; label: string; roles: Role[] }[] = [
  { href: "/settings/workflows", label: "Workflows", roles: ["founder", "admin"] },
  { href: "/settings/members", label: "Team Members", roles: ["founder", "admin"] },
  { href: "/settings/teams", label: "Departments", roles: ["founder"] },
  { href: "/settings/setting", label: "Capacity", roles: ["founder", "admin"] },
];

export function SettingsNav({ role }: { role: Role }) {
  const pathname = usePathname();
  return (
    <nav className="mb-6 flex flex-wrap gap-1 border-b pb-3">
      {links
        .filter((l) => l.roles.includes(role))
        .map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm hover:bg-muted",
              pathname.startsWith(l.href) && "bg-muted font-medium"
            )}
          >
            {l.label}
          </Link>
        ))}
    </nav>
  );
}
