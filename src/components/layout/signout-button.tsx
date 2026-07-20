"use client";

import { signOut } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button variant="outline" size="sm" className="w-full">
        Sign out
      </Button>
    </form>
  );
}
