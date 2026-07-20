"use client";

import { useActionState } from "react";
import { createState } from "@/lib/actions/states";
import type { ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StateForm() {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createState,
    {}
  );
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div>
        <Label htmlFor="name">New state</Label>
        <Input id="name" name="name" placeholder="e.g. In Review" required />
      </div>
      <div>
        <Label htmlFor="color">Color</Label>
        <Input id="color" name="color" type="color" defaultValue="#3b82f6" className="h-9 w-16 p-1" />
      </div>
      <label className="flex items-center gap-2 pb-2 text-sm">
        <input type="checkbox" name="isTerminal" value="true" /> Counts as done
      </label>
      <Button type="submit" disabled={pending}>Add state</Button>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
