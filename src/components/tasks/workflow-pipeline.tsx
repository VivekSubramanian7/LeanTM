"use client";

import type { WorkflowStep } from "@/lib/types/database";

/** Compact stage strip for a workflow task (current stage highlighted). */
export function StagePipeline({
  steps,
  currentStepId,
}: {
  steps: WorkflowStep[];
  currentStepId: string | null;
}) {
  if (steps.length === 0) return null;
  const ordered = [...steps].sort((a, b) => a.position - b.position);
  const currentPos =
    ordered.find((s) => s.id === currentStepId)?.position ?? -1;

  return (
    <div className="flex flex-wrap gap-1.5">
      {ordered.map((s) => {
        const done = s.position < currentPos;
        const active = s.id === currentStepId;
        return (
          <span
            key={s.id}
            className={`rounded-md border px-2 py-0.5 text-xs ${
              active
                ? "border-foreground bg-foreground text-background"
                : done
                  ? "border-muted-foreground/40 text-muted-foreground line-through"
                  : "border-border text-muted-foreground"
            }`}
            title={s.title}
          >
            {done ? "✓ " : active ? "● " : "○ "}
            {s.title}
          </span>
        );
      })}
    </div>
  );
}
