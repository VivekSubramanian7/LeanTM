"use client";

import Link from "next/link";
import type { Role } from "@/lib/types/database";
import { NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { LayersIcon } from "lucide-react";

const ROLE_LABEL: Record<Role, string> = {
  founder: "Founder",
  admin: "Admin",
  member: "Member",
};

export function AppSidebar({
  role,
  fullName,
  email,
  orgName,
  homeHref,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  role: Role;
  fullName: string;
  email: string;
  orgName: string;
  homeHref: string;
}) {
  return (
    <Sidebar
      collapsible="icon"
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="LeanTM"
              render={<Link href={homeHref} />}
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <LayersIcon className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">LeanTM</span>
                <span className="truncate text-xs text-sidebar-foreground/70">
                  {orgName}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain role={role} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          user={{
            name: fullName,
            email,
            roleLabel: ROLE_LABEL[role],
          }}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
