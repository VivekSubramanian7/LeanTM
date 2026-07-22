import type { DefinitionOfDoneItem } from "@/lib/types/database";

/** Parse client DoD textarea (one item per line) into a task checklist. */
export function parseDefinitionOfDone(
  raw: string | null | undefined
): DefinitionOfDoneItem[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean)
    .map((text) => ({ text, done: false }));
}
