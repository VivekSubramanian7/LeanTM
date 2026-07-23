"use client";

import { useState, useTransition } from "react";
import { fetchAvailableCapacity } from "@/lib/actions/capacity-check";
import type { AvailableCapacityRow } from "@/lib/utils/capacity";
import { Button } from "@/components/ui/button";

export function AvailableCapacity() {
  const [rows, setRows] = useState<AvailableCapacityRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    setError(null);
    startTransition(async () => {
      const result = await fetchAvailableCapacity();
      if ("error" in result) {
        setError(result.error);
        setRows(null);
        return;
      }
      setRows(result.rows);
    });
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-lg font-medium">Available capacity</h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={run}
          disabled={pending}
        >
          {pending
            ? "Checking…"
            : rows === null
              ? "Check availability"
              : "Refresh"}
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {rows === null && !error && !pending && (
        <p className="text-sm text-muted-foreground">
          Press the button to see who still has room today.
        </p>
      )}

      {pending && rows === null && (
        <p className="text-sm text-muted-foreground">Calculating…</p>
      )}

      {rows !== null && !pending && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Everyone in scope is at their daily limit (or inactive). Raise limits
          in Setting, or finish pending/overdue tasks.
        </p>
      )}

      {rows !== null && rows.length > 0 && (
        <div className="space-y-2">
          {rows.map((r) => (
            <div
              key={r.profileId}
              className="flex items-center justify-between rounded-md border p-3 text-sm"
            >
              <span className="font-medium">{r.fullName}</span>
              <span className="text-muted-foreground">
                {r.remaining === null
                  ? "Unlimited"
                  : `${r.remaining} left`}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
