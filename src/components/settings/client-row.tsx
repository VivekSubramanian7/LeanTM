"use client";

import { useActionState, useState } from "react";
import {
  deleteClientRecord,
  updateClientRecord,
} from "@/lib/actions/clients";
import type { ActionState } from "@/lib/actions/auth";
import type { Client, Profile } from "@/lib/types/database";
import { OnboardingPdfImport } from "@/components/settings/onboarding-pdf-import";
import { OnboardingBriefView } from "@/components/settings/onboarding-brief-view";
import { DefinitionOfDoneEditor } from "@/components/settings/definition-of-done-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ClientRow({
  client,
  admins,
  adminName,
}: {
  client: Client;
  admins: Pick<Profile, "id" | "full_name" | "role">[];
  adminName: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(client.name);
  const [adminId, setAdminId] = useState(client.admin_id ?? "");
  const [brief, setBrief] = useState(client.onboarding_brief ?? "");
  const [dod, setDod] = useState(client.definition_of_done ?? "");
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    updateClientRecord,
    {}
  );

  const dodLines = (client.definition_of_done ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="rounded-md border">
      <div className="flex flex-wrap items-center gap-3 p-3 text-sm">
        <button
          type="button"
          className="flex-1 text-left"
          onClick={() => setExpanded((v) => !v)}
        >
          <p className="font-medium">{client.name}</p>
          {client.contact_email && (
            <p className="text-muted-foreground">{client.contact_email}</p>
          )}
          {adminName && (
            <p className="text-muted-foreground">Admin: {adminName}</p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {expanded ? "Hide details" : "Show onboarding & DoD"}
          </p>
        </button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setName(client.name);
            setAdminId(client.admin_id ?? "");
            setBrief(client.onboarding_brief ?? "");
            setDod(client.definition_of_done ?? "");
            setExpanded(true);
            setEditing(true);
          }}
        >
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-red-600"
          onClick={async () => {
            if (!confirm(`Delete ${client.name}?`)) return;
            const res = await deleteClientRecord(client.id);
            if (res.error) alert(res.error);
          }}
        >
          Delete
        </Button>
      </div>

      {expanded && !editing && (
        <div className="space-y-4 border-t p-4 text-sm">
          <section className="space-y-2">
            <h3 className="font-medium">Admin</h3>
            <p className="text-muted-foreground">{adminName ?? "None"}</p>
          </section>
          <section className="space-y-2">
            <h3 className="font-medium">Definition of done</h3>
            {dodLines.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                {dodLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">No checklist defined.</p>
            )}
          </section>
          <section className="space-y-2">
            <h3 className="font-medium">Onboarding brief</h3>
            <OnboardingBriefView brief={client.onboarding_brief} />
          </section>
        </div>
      )}

      {expanded && editing && (
        <form
          action={async (fd) => {
            formAction(fd);
            setEditing(false);
          }}
          className="space-y-4 border-t p-4"
        >
          <input type="hidden" name="clientId" value={client.id} />
          <OnboardingPdfImport
            onImported={({ brief: nextBrief, suggestedName }) => {
              setBrief(nextBrief);
              if (suggestedName) setName(suggestedName);
            }}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`name-${client.id}`}>Client name</Label>
              <Input
                id={`name-${client.id}`}
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`email-${client.id}`}>Contact email</Label>
              <Input
                id={`email-${client.id}`}
                name="contactEmail"
                type="email"
                defaultValue={client.contact_email ?? ""}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor={`admin-${client.id}`}>Admin (optional)</Label>
              <select
                id={`admin-${client.id}`}
                name="adminId"
                className="h-9 w-full rounded-md border px-2 text-sm"
                value={adminId}
                onChange={(e) => setAdminId(e.target.value)}
              >
                <option value="">None</option>
                {admins.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                    {a.role === "founder" ? " (founder)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DefinitionOfDoneEditor
            id={`dod-${client.id}`}
            value={dod}
            onChange={setDod}
          />
          <div className="space-y-2">
            <Label htmlFor={`brief-${client.id}`}>Onboarding brief</Label>
            <p className="text-xs text-muted-foreground">
              Imported PDFs keep section headings (##), lists, and label/value
              rows. You can edit this structured text if needed.
            </p>
            <Textarea
              id={`brief-${client.id}`}
              name="onboardingBrief"
              rows={16}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              className="font-mono text-xs"
            />
            {brief.trim() && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">
                  Preview
                </p>
                <OnboardingBriefView brief={brief} />
              </div>
            )}
          </div>
          {state.error && (
            <p className="text-sm text-red-600">{state.error}</p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
