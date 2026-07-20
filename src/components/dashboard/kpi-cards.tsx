import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Kpis } from "@/lib/utils/metrics";

export function KpiCards({ kpis }: { kpis: Kpis }) {
  const items = [
    { label: "Total tasks", value: String(kpis.total) },
    { label: "Completed", value: String(kpis.completed) },
    { label: "Overdue", value: String(kpis.overdue) },
    {
      label: "On-time rate",
      value: kpis.onTimeRate === null ? "—" : `${Math.round(kpis.onTimeRate * 100)}%`,
    },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((i) => (
        <Card key={i.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {i.label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold">{i.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
