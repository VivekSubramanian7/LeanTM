import type { WorkflowGate } from "@/lib/types/database";
import type { TaskWithJoins } from "@/components/tasks/task-table";

function shortTitle(title: string): string {
  const parts = title.split(" — ");
  return parts.length > 1 ? parts[parts.length - 1]! : title;
}

function mark(gate: WorkflowGate | null): string {
  if (gate === "done") return "✓";
  if (gate === "active") return "●";
  return "○";
}

export function WorkflowPipeline({
  steps,
}: {
  steps: TaskWithJoins[];
}) {
  const ordered = [...steps].sort(
    (a, b) =>
      (a.workflow_step_position ?? 0) - (b.workflow_step_position ?? 0)
  );
  if (ordered.length === 0) return null;

  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Workflow
      </p>
      <div className="flex flex-wrap items-center gap-1 text-sm">
        {ordered.map((s, i) => (
          <span key={s.id} className="flex items-center gap-1">
            {i > 0 && (
              <span className="mx-1 text-muted-foreground">→</span>
            )}
            <span
              className={
                s.workflow_gate === "active"
                  ? "font-semibold"
                  : s.workflow_gate === "pending"
                    ? "text-muted-foreground"
                    : ""
              }
              title={s.workflow_gate ?? undefined}
            >
              {shortTitle(s.title)} {mark(s.workflow_gate)}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function GateBadge({ gate }: { gate: WorkflowGate | null }) {
  if (!gate) return null;
  const label =
    gate === "active" ? "Active" : gate === "done" ? "Done" : "Pending";
  const className =
    gate === "active"
      ? "bg-blue-600 text-white"
      : gate === "done"
        ? "bg-emerald-600 text-white"
        : "bg-muted text-muted-foreground";
  return (
    <span
      className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${className}`}
    >
      {label}
    </span>
  );
}
