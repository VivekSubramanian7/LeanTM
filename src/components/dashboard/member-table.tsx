import type { MemberMetrics } from "@/lib/utils/metrics";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

export function MemberTable({
  rows,
  nameOf,
}: {
  rows: MemberMetrics[];
  nameOf: (id: string) => string;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Member</TableHead>
          <TableHead className="text-right">Assigned</TableHead>
          <TableHead className="text-right">Completed</TableHead>
          <TableHead className="text-right">Overdue</TableHead>
          <TableHead className="text-right">On-time rate</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.assigneeId}>
            <TableCell className="font-medium">{nameOf(r.assigneeId)}</TableCell>
            <TableCell className="text-right">{r.total}</TableCell>
            <TableCell className="text-right">{r.completed}</TableCell>
            <TableCell className={`text-right ${r.overdue > 0 ? "font-medium text-red-600" : ""}`}>
              {r.overdue}
            </TableCell>
            <TableCell className="text-right">
              {r.onTimeRate === null ? "—" : `${Math.round(r.onTimeRate * 100)}%`}
            </TableCell>
          </TableRow>
        ))}
        {rows.length === 0 && (
          <TableRow>
            <TableCell colSpan={5} className="text-center text-muted-foreground">
              No assigned tasks yet
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
