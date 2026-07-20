import { addDays, format, parseISO } from "date-fns";

/** Due date for a workflow step, offset in days from the anchor task's due date. */
export function calcStepDueDate(anchorDueDate: string, offsetDays: number): string {
  return format(addDays(parseISO(anchorDueDate), offsetDays), "yyyy-MM-dd");
}
