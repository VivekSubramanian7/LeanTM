import Link from "next/link";
import {
  addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format,
  isSameMonth, parse, startOfMonth, startOfWeek,
} from "date-fns";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Task, TaskState } from "@/lib/types/database";

type CalTask = Task & { state: TaskState };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const params = await searchParams;
  await getCurrentProfile();
  const supabase = await createClient();

  const monthDate = params.month
    ? parse(params.month, "yyyy-MM", new Date())
    : new Date();
  const gridStart = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 });

  const { data: tasks } = await supabase
    .from("tasks")
    .select("*, state:task_states(*)")
    .gte("due_date", format(gridStart, "yyyy-MM-dd"))
    .lte("due_date", format(gridEnd, "yyyy-MM-dd"));

  const byDate = new Map<string, CalTask[]>();
  for (const t of (tasks ?? []) as CalTask[]) {
    const list = byDate.get(t.due_date) ?? [];
    list.push(t);
    byDate.set(t.due_date, list);
  }

  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const prev = format(addMonths(monthDate, -1), "yyyy-MM");
  const next = format(addMonths(monthDate, 1), "yyyy-MM");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{format(monthDate, "MMMM yyyy")}</h1>
        <div className="flex gap-2">
          <Link
            href={`/calendar?month=${prev}`}
            className="inline-flex h-7 items-center rounded-lg border border-border bg-background px-2.5 text-[0.8rem] hover:bg-muted"
          >
            ← Prev
          </Link>
          <Link
            href={`/calendar?month=${format(new Date(), "yyyy-MM")}`}
            className="inline-flex h-7 items-center rounded-lg border border-border bg-background px-2.5 text-[0.8rem] hover:bg-muted"
          >
            Today
          </Link>
          <Link
            href={`/calendar?month=${next}`}
            className="inline-flex h-7 items-center rounded-lg border border-border bg-background px-2.5 text-[0.8rem] hover:bg-muted"
          >
            Next →
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border bg-border">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="bg-muted p-2 text-center text-xs font-medium">
            {d}
          </div>
        ))}
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const dayTasks = byDate.get(key) ?? [];
          return (
            <div
              key={key}
              className={`min-h-24 bg-background p-1 ${
                isSameMonth(day, monthDate) ? "" : "opacity-40"
              }`}
            >
              <p className="mb-1 text-xs text-muted-foreground">{format(day, "d")}</p>
              <div className="space-y-1">
                {dayTasks.slice(0, 3).map((t) => (
                  <Link
                    key={t.id}
                    href="/tasks"
                    className="block truncate rounded px-1 py-0.5 text-xs text-white"
                    style={{ backgroundColor: t.state.color }}
                    title={t.title}
                  >
                    {t.title}
                  </Link>
                ))}
                {dayTasks.length > 3 && (
                  <p className="text-xs text-muted-foreground">
                    +{dayTasks.length - 3} more
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
