"use client";

import { deleteState, moveState } from "@/lib/actions/states";
import type { TaskState } from "@/lib/types/database";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function StateRow({ state }: { state: TaskState }) {
  return (
    <div className="flex items-center gap-3 rounded-md border p-3">
      <span className="h-4 w-4 rounded-full" style={{ backgroundColor: state.color }} />
      <span className="flex-1 font-medium">{state.name}</span>
      {state.is_terminal && <Badge variant="secondary">Done state</Badge>}
      <Button variant="ghost" size="sm" onClick={() => moveState(state.id, "up")}>↑</Button>
      <Button variant="ghost" size="sm" onClick={() => moveState(state.id, "down")}>↓</Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-red-600"
        onClick={async () => {
          const res = await deleteState(state.id);
          if (res.error) alert(res.error);
        }}
      >
        Delete
      </Button>
    </div>
  );
}
