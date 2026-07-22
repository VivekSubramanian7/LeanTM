import type { AvailableCapacityRow } from "@/lib/utils/capacity";

export function AvailableCapacity({ rows }: { rows: AvailableCapacityRow[] }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-medium">Available capacity</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Everyone in scope is at their daily limit (or inactive). Raise limits
          in Setting, or finish pending/overdue tasks.
        </p>
      ) : (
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
