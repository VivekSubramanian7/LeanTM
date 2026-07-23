"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signIn, type ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    signIn,
    {}
  );
  return (
    <Card
      className={cn(
        "rounded-[0.75rem] shadow-[0_0_0_1px_color-mix(in_oklch,var(--foreground)_9%,transparent),0_1px_2px_color-mix(in_oklch,var(--foreground)_4%,transparent)]",
        "ring-0"
      )}
    >
      <CardHeader>
        <CardTitle>Sign in to LeanTM</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="tracking-[0.01em]">
              Email
            </Label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="h-9 rounded-[0.56rem] bg-[color-mix(in_oklch,var(--background)_92%,var(--muted))] focus-visible:bg-background focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_35%,transparent)]"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password" className="tracking-[0.01em]">
              Password
            </Label>
            <Input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="h-9 rounded-[0.56rem] bg-[color-mix(in_oklch,var(--background)_92%,var(--muted))] focus-visible:bg-background focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_35%,transparent)]"
            />
          </div>
          {state.error && (
            <p className="text-[0.8125rem] leading-snug text-destructive">
              {state.error}
            </p>
          )}
          <Button
            type="submit"
            className="w-full rounded-[0.56rem] transition-[background-color,transform] duration-160 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
            disabled={pending}
          >
            {pending ? "Signing in…" : "Sign in"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            New agency?{" "}
            <Link className="underline underline-offset-2" href="/signup">
              Create an organization
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
