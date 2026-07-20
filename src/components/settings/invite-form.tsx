"use client";

import { useActionState } from "react";
import { inviteUser } from "@/lib/actions/invites";
import type { ActionState } from "@/lib/actions/auth";
import type { Profile, Role } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function InviteForm({
  actorRole,
  admins,
}: {
  actorRole: Role;
  admins: Profile[];
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    inviteUser,
    {}
  );
  const isFounder = actorRole === "founder";
  return (
    <form
      action={formAction}
      className="flex flex-wrap items-end gap-3 rounded-md border p-4"
    >
      <div>
        <Label htmlFor="email">Invite by email</Label>
        <Input id="email" name="email" type="email" required className="w-64" />
      </div>
      {isFounder ? (
        <>
          <div>
            <Label htmlFor="role">Role</Label>
            <select
              id="role"
              name="role"
              className="block h-9 rounded-md border px-2 text-sm"
            >
              <option value="admin">Admin</option>
              <option value="member">Team member</option>
            </select>
          </div>
          <div>
            <Label htmlFor="adminId">Reports to (for members)</Label>
            <select
              id="adminId"
              name="adminId"
              className="block h-9 rounded-md border px-2 text-sm"
              defaultValue=""
            >
              <option value="">—</option>
              {admins.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.full_name}
                </option>
              ))}
            </select>
          </div>
        </>
      ) : (
        <input type="hidden" name="role" value="member" />
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send invite"}
      </Button>
      {state.error && (
        <p className="w-full text-sm text-red-600">{state.error}</p>
      )}
      {state.message && (
        <p className="w-full text-sm text-muted-foreground">{state.message}</p>
      )}
      {state.inviteUrl && (
        <p className="w-full break-all rounded-md bg-muted p-2 text-sm">
          Accept link:{" "}
          <a className="underline" href={state.inviteUrl} target="_blank" rel="noreferrer">
            {state.inviteUrl}
          </a>
        </p>
      )}
    </form>
  );
}
