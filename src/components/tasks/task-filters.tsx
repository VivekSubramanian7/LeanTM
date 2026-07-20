"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Client, Profile, TaskState } from "@/lib/types/database";

function FilterSelect({
  name,
  label,
  options,
}: {
  name: string;
  label: string;
  options: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return (
    <select
      className="h-9 rounded-md border px-2 text-sm"
      value={searchParams.get(name) ?? ""}
      onChange={(e) => {
        const params = new URLSearchParams(searchParams);
        if (e.target.value) params.set(name, e.target.value);
        else params.delete(name);
        router.replace(`${pathname}?${params.toString()}`);
      }}
    >
      <option value="">{label}: all</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.name}</option>
      ))}
    </select>
  );
}

export function TaskFilters({
  states,
  profiles,
  clients,
}: {
  states: TaskState[];
  profiles: Profile[];
  clients: Client[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <FilterSelect name="state" label="State" options={states} />
      <FilterSelect
        name="assignee"
        label="Assignee"
        options={profiles.map((p) => ({ id: p.id, name: p.full_name }))}
      />
      <FilterSelect name="client" label="Client" options={clients} />
    </div>
  );
}
