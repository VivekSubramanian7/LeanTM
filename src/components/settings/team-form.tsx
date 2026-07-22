"use client";

import { useActionState } from "react";
import { createTeam } from "@/lib/actions/teams";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function TeamForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createTeam,
    {}
  );
  return (
    <form action={formAction} className="flex items-end gap-3">
      <Input name="name" placeholder="New department name" required className="max-w-xs" />
      <Button type="submit" disabled={pending}>Create department</Button>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
