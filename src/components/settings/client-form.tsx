"use client";

import { useActionState } from "react";
import { createClientRecord } from "@/lib/actions/clients";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ClientForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createClientRecord,
    {}
  );
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div>
        <Label htmlFor="name">Client name</Label>
        <Input id="name" name="name" required />
      </div>
      <div>
        <Label htmlFor="contactEmail">Contact email (optional)</Label>
        <Input id="contactEmail" name="contactEmail" type="email" />
      </div>
      <Button type="submit" disabled={pending}>Add client</Button>
      {state.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
