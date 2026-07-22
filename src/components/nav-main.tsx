"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/types/database";
import { PRIMARY_NAV, isNavActive } from "@/lib/navigation";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  Building2Icon,
  CalendarDaysIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  Settings2Icon,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboardIcon,
  "/tasks": ListTodoIcon,
  "/calendar": CalendarDaysIcon,
  "/clients": Building2Icon,
  "/settings": Settings2Icon,
};

export function NavMain({ role }: { role: Role }) {
  const pathname = usePathname();
  const visible = PRIMARY_NAV.filter((l) => l.roles.includes(role));

  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {visible.map((item) => {
            const Icon = ICONS[item.href] ?? ListTodoIcon;
            const active = isNavActive(pathname, item.href);
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={item.label}
                  render={<Link href={item.href} aria-current={active ? "page" : undefined} />}
                >
                  <Icon />
                  <span>{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
