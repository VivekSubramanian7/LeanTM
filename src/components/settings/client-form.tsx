"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { createClientRecord } from "@/lib/actions/clients";
import type { ActionState } from "@/lib/actions/auth";
import type { Profile } from "@/lib/types/database";
import { OnboardingPdfImport } from "@/components/settings/onboarding-pdf-import";
import { OnboardingBriefView } from "@/components/settings/onboarding-brief-view";
import { DefinitionOfDoneEditor } from "@/components/settings/definition-of-done-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ClientForm({
  admins,
}: {
  admins: Pick<Profile, "id" | "full_name" | "role">[];
}) {
  const [name, setName] = useState("");
  const [brief, setBrief] = useState("");
  const [dod, setDod] = useState("");
  const [formKey, setFormKey] = useState(0);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    createClientRecord,
    {}
  );
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && !state.error) {
      setName("");
      setBrief("");
      setDod("");
      setFormKey((k) => k + 1);
    }
    wasPending.current = pending;
  }, [pending, state.error]);

  return (
    <form key={formKey} action={formAction} className="space-y-4 rounded-md border p-4">
      <p className="text-sm font-medium">Add client</p>

      <OnboardingPdfImport
        key={`pdf-${formKey}`}
        onImported={({ brief: nextBrief, suggestedName }) => {
          setBrief(nextBrief);
          if (suggestedName) setName(suggestedName);
        }}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="name">Client name</Label>
          <Input
            id="name"
            name="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="contactEmail">Contact email (optional)</Label>
          <Input id="contactEmail" name="contactEmail" type="email" />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="adminId">Admin (optional)</Label>
          <select
            id="adminId"
            name="adminId"
            className="h-9 w-full rounded-md border px-2 text-sm"
            defaultValue=""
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
        id="definitionOfDone"
        value={dod}
        onChange={setDod}
      />

      <div className="space-y-2">
        <Label htmlFor="onboardingBrief">Onboarding brief</Label>
        <p className="text-xs text-muted-foreground">
          PDF import keeps the document sections (USPs, deliverables, social,
          contacts, etc.).
        </p>
        <Textarea
          id="onboardingBrief"
          name="onboardingBrief"
          rows={12}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          placeholder="Import a PDF above, or type the brief here"
          className="font-mono text-xs"
        />
        {brief.trim() && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Preview</p>
            <OnboardingBriefView brief={brief} />
          </div>
        )}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add client"}
      </Button>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
