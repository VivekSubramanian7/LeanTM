"use client";

import { useEffect, useState } from "react";
import { toggleDefinitionOfDoneItem } from "@/lib/actions/tasks";
import type { DefinitionOfDoneItem } from "@/lib/types/database";

export function DefinitionOfDoneChecklist({
  taskId,
  items,
  canToggle,
}: {
  taskId: string;
  items: DefinitionOfDoneItem[];
  canToggle: boolean;
}) {
  const [list, setList] = useState(items);
  const [pendingIdx, setPendingIdx] = useState<number | null>(null);

  useEffect(() => {
    setList(items);
  }, [taskId, items]);

  if (!list.length) return null;

  return (
    <div className="space-y-2 rounded-md border p-3">
      <p className="text-sm font-medium">Definition of done</p>
      <ul className="space-y-2">
        {list.map((item, index) => (
          <li key={`${item.text}-${index}`} className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1"
              checked={item.done}
              disabled={!canToggle || pendingIdx === index}
              onChange={async (e) => {
                const done = e.target.checked;
                setPendingIdx(index);
                const prev = list;
                setList((cur) =>
                  cur.map((row, i) => (i === index ? { ...row, done } : row))
                );
                const res = await toggleDefinitionOfDoneItem(
                  taskId,
                  index,
                  done
                );
                setPendingIdx(null);
                if (res.error) {
                  setList(prev);
                  alert(res.error);
                }
              }}
            />
            <span
              className={`text-sm ${
                item.done ? "text-muted-foreground line-through" : ""
              }`}
            >
              {item.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
