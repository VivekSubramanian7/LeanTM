"use client";

import { useState, useTransition } from "react";
import {
  setCapacityBlockOverwork,
  setMemberMaxTasksPerDay,
} from "@/lib/actions/well";
import type { Profile } from "@/lib/types/database";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function CapacityPolicyToggle({
  blockOverwork,
  canEdit,
}: {
  blockOverwork: boolean;
  canEdit: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [on, setOn] = useState(blockOverwork);

  return (
    <section className="space-y-3 rounded-md border p-4">
      <h2 className="text-lg font-medium">When someone is at their daily limit</h2>
      <div className="flex items-start gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          disabled={!canEdit || pending}
          onClick={() => {
            if (!canEdit) return;
            const next = !on;
            setOn(next);
            start(async () => {
              const res = await setCapacityBlockOverwork(next);
              if (res.error) {
                setOn(!next);
                setError(res.error);
              } else {
                setError(null);
              }
            });
          }}
          className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${
            on ? "bg-foreground" : "bg-muted"
          } disabled:opacity-50`}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-background shadow transition-transform ${
              on ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
        <div className="space-y-1 text-sm">
          {on ? (
            <>
              <p className="font-medium">Don’t allow assigning over the limit</p>
              <p className="text-muted-foreground">
                New or reassigned tasks due today are blocked once someone hits
                their max. Pick someone who still has capacity.
              </p>
            </>
          ) : (
            <>
              <p className="font-medium">Still allow assigning tasks</p>
              <p className="text-muted-foreground">
                You can assign ad-hoc work even if the person has no capacity
                left today. The Available capacity list still shows who has
                room.
              </p>
            </>
          )}
          {!canEdit && (
            <p className="text-muted-foreground">
              Only the founder can change this setting.
            </p>
          )}
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}

export function MemberCapacityRow({ member }: { member: Profile }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isUnlimited = member.max_tasks_per_day == null;
  const [mode, setMode] = useState<"unlimited" | "limited">(
    isUnlimited ? "unlimited" : "limited"
  );
  const [value, setValue] = useState(
    String(member.max_tasks_per_day ?? 5)
  );

  function save(nextMode: "unlimited" | "limited", nextValue: string) {
    start(async () => {
      const max =
        nextMode === "unlimited"
          ? null
          : Math.max(1, Math.min(50, Number.parseInt(nextValue, 10) || 1));
      const res = await setMemberMaxTasksPerDay(member.id, max);
      if (res.error) setError(res.error);
      else {
        setError(null);
        if (max != null) setValue(String(max));
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
      <div className="min-w-[10rem] flex-1">
        <p className="font-medium">{member.full_name}</p>
        <p className="text-muted-foreground">{member.email}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor={`cap-mode-${member.id}`}>Max tasks due per day</Label>
          <select
            id={`cap-mode-${member.id}`}
            className="h-9 rounded-md border px-2 text-sm"
            value={mode}
            disabled={pending}
            onChange={(e) => {
              const next = e.target.value as "unlimited" | "limited";
              setMode(next);
              save(next, value);
            }}
          >
            <option value="unlimited">Unlimited</option>
            <option value="limited">Limited</option>
          </select>
        </div>
        {mode === "limited" && (
          <div className="flex items-end gap-2">
            <Input
              type="number"
              min={1}
              max={50}
              className="w-20"
              value={value}
              disabled={pending}
              onChange={(e) => setValue(e.target.value)}
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={pending}
              onClick={() => save("limited", value)}
            >
              Save
            </Button>
          </div>
        )}
      </div>
      {error && <p className="w-full text-sm text-red-600">{error}</p>}
    </div>
  );
}
