import type {
  Task,
  TaskStage,
  TaskState,
  WorkflowStep,
} from "@/lib/types/database";

export type TaskStageWithJoins = TaskStage & {
  workflow_step: WorkflowStep | null;
  assignee: { full_name: string } | null;
};

export type TaskWithJoins = Task & {
  assignee: { full_name: string } | null;
  state: TaskState | null;
  client: { name: string } | null;
  current_step: WorkflowStep | null;
  task_stages?: TaskStageWithJoins[];
};

/** Supabase select for tasks with assignee, state, client, current step, and stages. */
export const TASK_SELECT =
  "*, assignee:profiles!tasks_assignee_id_fkey(full_name), state:task_states!tasks_state_id_fkey(*), client:clients(name), current_step:workflow_steps!tasks_current_step_id_fkey(*), task_stages(*, workflow_step:workflow_steps(*), assignee:profiles!task_stages_assignee_id_fkey(full_name))";

/** Prefer embedded join; fall back to org states by state_id. */
export function resolveTaskState(
  task: { state_id: string; state?: TaskState | null },
  states: TaskState[]
): TaskState | null {
  if (task.state?.id) return task.state;
  return states.find((s) => s.id === task.state_id) ?? null;
}

/** Display status: workflow stage title when present, else org task state. */
export function resolveTaskStatusLabel(
  task: {
    current_step?: WorkflowStep | null;
    state_id: string;
    state?: TaskState | null;
  },
  states: TaskState[]
): { name: string; color: string; isTerminal: boolean } | null {
  if (task.current_step?.title) {
    const orgState = resolveTaskState(task, states);
    return {
      name: task.current_step.title,
      color: orgState?.color ?? "#6b7280",
      isTerminal: !!orgState?.is_terminal,
    };
  }
  const state = resolveTaskState(task, states);
  if (!state) return null;
  return {
    name: state.name,
    color: state.color,
    isTerminal: state.is_terminal,
  };
}
