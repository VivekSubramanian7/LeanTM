"use client";

import type { Role } from "@/lib/types/database";
import { homeHrefForRole } from "@/lib/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

export function AppShell({
  role,
  fullName,
  email,
  orgName,
  children,
}: {
  role: Role;
  fullName: string;
  email: string;
  orgName: string;
  children: React.ReactNode;
}) {
  const homeHref = homeHrefForRole(role);

  return (
    <SidebarProvider>
      <AppSidebar
        role={role}
        fullName={fullName}
        email={email}
        orgName={orgName}
        homeHref={homeHref}
      />
      <SidebarInset className="min-h-0 overflow-auto">
        <SiteHeader homeHref={homeHref} />
        <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 p-4 pt-0 md:gap-5 md:p-6 md:pt-0">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
