"use client";

import { useRef, useState } from "react";
import { parseOnboardingPdf } from "@/lib/actions/clients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function OnboardingPdfImport({
  onImported,
}: {
  onImported: (result: { brief: string; suggestedName: string | null }) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  return (
    <div className="space-y-2 rounded-md border border-dashed p-3">
      <Label htmlFor="onboarding-pdf">Import onboarding PDF (optional)</Label>
      <p className="text-xs text-muted-foreground">
        Upload the client onboarding document. Content is kept in document
        sections (USPs, deliverables, social, contacts, etc.) — not a flat text
        dump. You can edit before saving.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          ref={inputRef}
          id="onboarding-pdf"
          type="file"
          accept="application/pdf,.pdf"
          className="max-w-xs"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            setFileName(file?.name ?? null);
            setError(null);
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={async () => {
            const file = inputRef.current?.files?.[0];
            if (!file) {
              setError("Choose a PDF first");
              return;
            }
            setPending(true);
            setError(null);
            const fd = new FormData();
            fd.set("file", file);
            const res = await parseOnboardingPdf(fd);
            setPending(false);
            if (res.error || !res.brief) {
              setError(res.error ?? "Could not read PDF");
              return;
            }
            onImported({
              brief: res.brief,
              suggestedName: res.suggestedName ?? null,
            });
          }}
        >
          {pending ? "Reading…" : "Import PDF"}
        </Button>
      </div>
      {fileName && (
        <p className="text-xs text-muted-foreground">Selected: {fileName}</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
