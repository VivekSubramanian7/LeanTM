export type Role = "founder" | "admin" | "member";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  capacity_block_overwork: boolean;
  created_at: string;
}

export interface Profile {
  id: string;
  org_id: string;
  role: Role;
  full_name: string;
  email: string;
  admin_id: string | null;
  is_active: boolean;
  /** null = Unlimited */
  max_tasks_per_day: number | null;
  created_at: string;
}

export interface Team {
  id: string;
  org_id: string;
  name: string;
  created_at: string;
}

export interface TaskState {
  id: string;
  org_id: string;
  name: string;
  position: number;
  color: string;
  is_terminal: boolean;
}

export interface Client {
  id: string;
  org_id: string;
  name: string;
  contact_email: string | null;
  /** Optional admin/founder responsible for this client. */
  admin_id: string | null;
  /** One checklist item per line; copied onto tasks at create. */
  definition_of_done: string | null;
  /** Onboarding / brand brief for client detail. */
  onboarding_brief: string | null;
  created_at: string;
}

export type DefinitionOfDoneItem = {
  text: string;
  done: boolean;
};

export interface Workflow {
  id: string;
  org_id: string;
  name: string;
  created_by: string | null;
  created_at: string;
}

export interface WorkflowStep {
  id: string;
  workflow_id: string;
  position: number;
  title: string;
  assignee_team_id: string | null;
  due_date_offset_days: number;
  created_at: string;
}

/** @deprecated Legacy child-task gate; unused for new single-task stages. */
export type WorkflowGate = "pending" | "active" | "done";

export interface TaskStage {
  id: string;
  task_id: string;
  workflow_step_id: string;
  assignee_id: string | null;
  due_date: string; // yyyy-MM-dd
  completed_at: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  org_id: string;
  title: string;
  description: string | null;
  caption: string | null;
  subcopy: string | null;
  feed: string | null;
  notes: string | null;
  posted_link: string | null;
  /** Checklist from client DoD: [{ text, done }] */
  definition_of_done: DefinitionOfDoneItem[];
  created_by: string | null;
  assignee_id: string | null;
  client_id: string | null;
  state_id: string;
  due_date: string; // yyyy-MM-dd
  workflow_id: string | null;
  current_step_id: string | null;
  /** @deprecated Legacy nested workflow children */
  parent_task_id: string | null;
  /** @deprecated Legacy nested workflow children */
  workflow_step_position: number | null;
  /** @deprecated Legacy nested workflow children */
  workflow_gate: WorkflowGate | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

/** PNG/JPEG file attached to a task (private Storage). */
export interface TaskAttachment {
  id: string;
  org_id: string;
  task_id: string;
  storage_path: string;
  file_name: string;
  mime_type: "image/png" | "image/jpeg";
  byte_size: number;
  created_by: string | null;
  created_at: string;
}

export interface Invitation {
  id: string;
  org_id: string;
  email: string;
  role: "admin" | "member";
  invited_by: string | null;
  admin_id: string | null;
  token: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}
